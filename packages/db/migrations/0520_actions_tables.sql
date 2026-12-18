-- phase: expand
-- requirements: SA-001, SA-003, SA-005, SA-008, SA-015, SA-016, SA-021, SA-043, SA-044, ACT-02, STD-DB-20, STD-DB-26
-- Smart actions: typed work items tied to a rental or an asset. There is no title, description, category, priority or custom field (SA-016).
-- Types are the closed seven of the guardrails: DELIVER, COLLECT, RETURN, INSPECT, REPAIR, REPLACE, EXTEND. Slice 2 enables the first four
-- (S2-T5); the CHECK allows all seven so no migration is needed when the others switch on.
-- SA-015: the CHECK below covers "asset_id or rental_id". The deferred "at least one smart_action_line" constraint, the Appendix B
-- transition trigger (SA-001), the Appendix D partial unique indexes (SA-019) and the revision table (SA-022, SA-028) are owned by S2-T5 and not built here.
-- action_event and action_note are insert-only (SA-005, SA-043): app_user has SELECT and INSERT only. A saved note cannot be edited or deleted.
-- One event holds at most one note (UNIQUE on event_id). event kinds are the 20 base kinds of _vocabulary.md section 5; specs that add kinds
-- (vendors, service-and-replacement) widen the CHECK in their own expand migration.

CREATE TABLE actions.smart_action (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  type text NOT NULL CHECK (type IN ('DELIVER', 'COLLECT', 'RETURN', 'INSPECT', 'REPAIR', 'REPLACE', 'EXTEND')),
  state text NOT NULL CHECK (state IN ('requested', 'proposed', 'approved', 'assigned', 'executing', 'verified', 'completed', 'blocked', 'cancelled')),
  origin text NOT NULL CHECK (origin IN ('operator', 'ai_proposal', 'link_request', 'system')),
  rental_id uuid,
  asset_id uuid,
  assignee_id uuid,
  due_at timestamptz,
  blocked_reason text CHECK (blocked_reason IN ('awaiting_stock', 'awaiting_vendor', 'awaiting_customer', 'awaiting_approval', 'awaiting_parts')),
  resume_state text CHECK (resume_state IN ('approved', 'assigned', 'executing')),
  cancel_reason text CHECK (cancel_reason IN ('withdrawn', 'no_longer_needed', 'customer_changed_mind', 'superseded', 'rejected', 'declined', 'rental_cancelled', 'asset_retired', 'asset_lost')),
  approval_reason text CHECK (approval_reason IN ('reserved_rental', 'active_rental', 'no_approval_point', 'point_off', 'below_threshold')),
  approved_by uuid,
  policy_version integer,
  proposed_by uuid NOT NULL,
  row_version integer NOT NULL DEFAULT 1 CHECK (row_version >= 1),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  FOREIGN KEY (org_id, rental_id) REFERENCES rental.rental (org_id, id),
  FOREIGN KEY (org_id, asset_id) REFERENCES catalog.asset_unit (org_id, id),
  CHECK (rental_id IS NOT NULL OR asset_id IS NOT NULL),
  CHECK ((state = 'blocked') = (blocked_reason IS NOT NULL AND resume_state IS NOT NULL)),
  CHECK ((state = 'cancelled') = (cancel_reason IS NOT NULL))
);

CREATE INDEX smart_action_state_idx ON actions.smart_action (org_id, state, due_at);
CREATE INDEX smart_action_assignee_idx ON actions.smart_action (org_id, assignee_id) WHERE assignee_id IS NOT NULL;
CREATE INDEX smart_action_rental_idx ON actions.smart_action (org_id, rental_id) WHERE rental_id IS NOT NULL;
CREATE INDEX smart_action_asset_idx ON actions.smart_action (org_id, asset_id) WHERE asset_id IS NOT NULL;

ALTER TABLE actions.smart_action ENABLE ROW LEVEL SECURITY;
ALTER TABLE actions.smart_action FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON actions.smart_action
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE ON actions.smart_action TO app_user;

-- removed_at records SA-029 (an unaffected line removed from an approved action); the row is never deleted.
CREATE TABLE actions.smart_action_line (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  action_id uuid NOT NULL,
  rental_id uuid NOT NULL,
  rental_line_id uuid NOT NULL,
  removed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  FOREIGN KEY (org_id, action_id) REFERENCES actions.smart_action (org_id, id),
  FOREIGN KEY (org_id, rental_id, rental_line_id) REFERENCES rental.rental_line (org_id, rental_id, id),
  UNIQUE (org_id, action_id, rental_line_id)
);

CREATE INDEX smart_action_line_line_idx ON actions.smart_action_line (org_id, rental_line_id);

ALTER TABLE actions.smart_action_line ENABLE ROW LEVEL SECURITY;
ALTER TABLE actions.smart_action_line FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON actions.smart_action_line
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT ON actions.smart_action_line TO app_user;

GRANT UPDATE (removed_at) ON actions.smart_action_line TO app_user;

CREATE TABLE actions.action_event (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  seq bigint GENERATED ALWAYS AS IDENTITY,
  action_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN (
    'requested', 'proposed', 'auto_approved', 'approved', 'rejected', 'assigned', 'reassigned', 'started', 'blocked', 'unblocked',
    'amended', 'amendment_approved', 'amendment_rejected', 'effect_recorded', 'evidence_attached', 'verified', 'verification_failed',
    'vendor_reported', 'completed', 'cancelled'
  )),
  actor_type text NOT NULL CHECK (actor_type IN ('user', 'link', 'system')),
  actor_id uuid,
  from_state text,
  to_state text,
  command_id uuid NOT NULL,
  effect_ref jsonb,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  client_occurred_at timestamptz,
  PRIMARY KEY (org_id, id),
  FOREIGN KEY (org_id, action_id) REFERENCES actions.smart_action (org_id, id),
  UNIQUE (org_id, command_id, action_id, kind),
  CHECK (actor_type <> 'user' OR actor_id IS NOT NULL)
);

CREATE INDEX action_event_action_idx ON actions.action_event (org_id, action_id, seq);

ALTER TABLE actions.action_event ENABLE ROW LEVEL SECURITY;
ALTER TABLE actions.action_event FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON actions.action_event
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT ON actions.action_event TO app_user;

CREATE TABLE actions.action_note (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL,
  author_id uuid NOT NULL,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 500),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  FOREIGN KEY (org_id, event_id) REFERENCES actions.action_event (org_id, id),
  UNIQUE (org_id, event_id)
);

ALTER TABLE actions.action_note ENABLE ROW LEVEL SECURITY;
ALTER TABLE actions.action_note FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON actions.action_note
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT ON actions.action_note TO app_user;
