-- phase: expand
-- requirements: NTF-002, NTF-005, NTF-007, NTF-019, NTF-020, NTF-023, NTF-026, NTF-028, NTF-033, NTF-038, NTF-039, NTF-041, NTF-055, STD-DB-02, STD-DB-04
-- The comms schema of system notices. Nothing here is published to PowerSync and powersync_repl gets no grant.
-- A notice, its attempts and their events are never changed (NTF-028): status is derived from comms.delivery_event, and comms.send_job is the only
-- mutable queue state. A notice holds a recipient reference and typed fields, never an address (NTF-007); the address is resolved at send time and
-- recorded on the attempt.
-- type lists the organization notice types of Appendix A only. The platform types (NTF-051..053) and their table without org_id are not built here.
-- A link_issued or otp secret is held sealed on the job and is gone once the job is done (NTF-020).
-- comms.org_sender.quiet_hours is reserved and unused (NTF-038): app_user may not write it, on insert or update.
-- A provider message id belongs to one organization (needs btree_gist, 0500). A retried send may get the same id again, so it may repeat inside one.
-- comms.org_hold_event is written by the operator path only (NTF-055), so app_user can only read it.

CREATE SCHEMA comms AUTHORIZATION migrator;
GRANT USAGE ON SCHEMA comms TO app_user;

CREATE TABLE comms.notice (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  type text NOT NULL CHECK (type IN ('rental_reserved', 'handover_acknowledged', 'line_returned', 'return_due_soon', 'return_overdue', 'action_status_changed', 'otp', 'contact_changed', 'member_invite', 'link_issued')),
  event_id uuid,
  recipient_kind text NOT NULL CHECK (recipient_kind IN ('billing_contact', 'recipient', 'member', 'vendor_contact', 'link')),
  recipient_id uuid NOT NULL,
  subject_kind text CHECK (subject_kind IN ('rental', 'action', 'customer')),
  subject_id uuid,
  rental_line_id uuid,
  fields jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(fields) = 'object'),
  not_before timestamptz NOT NULL DEFAULT clock_timestamp(),
  send_by timestamptz NOT NULL,
  dedupe_key text NOT NULL CHECK (dedupe_key <> ''),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  UNIQUE (org_id, event_id, recipient_kind),
  UNIQUE (org_id, dedupe_key),
  CHECK ((subject_kind IS NULL) = (subject_id IS NULL)),
  CHECK (rental_line_id IS NULL OR subject_kind IS NOT DISTINCT FROM 'rental')
);

CREATE INDEX notice_subject_idx ON comms.notice (org_id, subject_kind, subject_id) WHERE subject_id IS NOT NULL;

CREATE TABLE comms.delivery_attempt (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  notice_id uuid NOT NULL,
  attempt_no integer NOT NULL CHECK (attempt_no > 0),
  channel text NOT NULL DEFAULT 'email' CHECK (channel = 'email'),
  address text CHECK (address <> ''),
  locale text CHECK (locale IN ('en-IN', 'hi-IN', 'te-IN', 'ta-IN', 'kn-IN', 'mr-IN', 'bn-IN')),
  template_version text CHECK (template_version <> ''),
  reply_to text CHECK (reply_to <> ''),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  UNIQUE (org_id, notice_id, attempt_no),
  FOREIGN KEY (org_id, notice_id) REFERENCES comms.notice (org_id, id)
);

-- status is NULL for a provider event that changes no status (an unknown type is stored and ignored, NTF-023). "Delayed" and "Reported as spam"
-- are read from provider_event_type. Open, click and received events are never stored (NTF-021, NTF-028).
CREATE TABLE comms.delivery_event (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  attempt_id uuid NOT NULL,
  status text CHECK (status IN ('queued', 'sent', 'delivered', 'bounced', 'failed', 'suppressed')),
  reason text,
  provider_event_type text CHECK (provider_event_type <> '' AND provider_event_type NOT IN ('email.opened', 'email.clicked', 'email.received')),
  provider_message_id text CHECK (provider_message_id <> ''),
  svix_id text CHECK (svix_id <> ''),
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  UNIQUE (org_id, svix_id),
  FOREIGN KEY (org_id, attempt_id) REFERENCES comms.delivery_attempt (org_id, id),
  CONSTRAINT delivery_event_message_one_org EXCLUDE USING gist (provider_message_id WITH =, org_id WITH <>) WHERE (provider_message_id IS NOT NULL),
  CHECK (status IS NOT NULL OR provider_event_type IS NOT NULL),
  CHECK (svix_id IS NULL OR provider_event_type IS NOT NULL),
  CONSTRAINT delivery_event_reason_check CHECK (CASE
    WHEN reason IS NULL THEN status IS DISTINCT FROM 'suppressed'
    WHEN status = 'suppressed' THEN reason IN ('no_verified_contact', 'recipient_inactive', 'opted_out', 'email_disabled', 'fact_changed', 'address_undeliverable')
    WHEN status IN ('bounced', 'failed') THEN reason IN ('provider_unavailable', 'expired_unsent', 'invalid_recipient', 'provider_rejected', 'bounced', 'provider_suppressed')
    ELSE false
  END)
);

CREATE INDEX delivery_event_attempt_idx ON comms.delivery_event (org_id, attempt_id);

CREATE TABLE comms.send_job (
  org_id uuid NOT NULL,
  notice_id uuid NOT NULL,
  lane text NOT NULL DEFAULT 'normal' CHECK (lane IN ('priority', 'normal')),
  tries integer NOT NULL DEFAULT 0 CHECK (tries >= 0),
  next_try_at timestamptz NOT NULL,
  sealed_secret text CHECK (sealed_secret LIKE 'v1.%'),
  done_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, notice_id),
  FOREIGN KEY (org_id, notice_id) REFERENCES comms.notice (org_id, id),
  CHECK (done_at IS NULL OR sealed_secret IS NULL)
);

CREATE INDEX send_job_due_idx ON comms.send_job (next_try_at) WHERE done_at IS NULL;

CREATE TABLE comms.org_sender (
  org_id uuid NOT NULL PRIMARY KEY,
  display_name text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 60 AND display_name !~ '[\r\n]'),
  reply_to text NOT NULL CHECK (reply_to <> '' AND reply_to !~ '[\r\n]'),
  footer_line text CHECK (char_length(footer_line) <= 160 AND footer_line !~ '[\r\n]'),
  support_phone text CHECK (char_length(support_phone) <= 40 AND support_phone !~ '[\r\n]'),
  quiet_hours jsonb,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

-- notice_type NULL is the email channel as a whole. Only the optional types of Appendix A can be listed (NTF-033).
CREATE TABLE comms.preference_event (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  contact_kind text NOT NULL CHECK (contact_kind IN ('customer', 'recipient')),
  contact_id uuid NOT NULL,
  notice_type text CHECK (notice_type IN ('rental_reserved', 'handover_acknowledged', 'line_returned', 'return_due_soon', 'return_overdue', 'action_status_changed')),
  enabled boolean NOT NULL,
  source text NOT NULL CHECK (source IN ('staff', 'link', 'provider_complaint')),
  reason text CHECK (reason IN ('customer_request', 'entered_in_error')),
  actor_type text NOT NULL CHECK (actor_type IN ('user', 'link', 'system')),
  actor_id uuid,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  CHECK ((actor_type = 'system') = (actor_id IS NULL))
);

CREATE INDEX preference_event_contact_idx ON comms.preference_event (org_id, contact_kind, contact_id, created_at);

CREATE TABLE comms.org_hold_event (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  held boolean NOT NULL,
  operator_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id)
);

CREATE INDEX org_hold_event_latest_idx ON comms.org_hold_event (org_id, created_at);

-- Counts per organization, day and sending subdomain (NTF-016, NTF-055). DELETE is granted for the 90-day retention.
CREATE TABLE comms.send_daily_count (
  org_id uuid NOT NULL,
  day date NOT NULL,
  subdomain text NOT NULL CHECK (subdomain IN ('sign_in', 'notice')),
  sent integer NOT NULL DEFAULT 0 CHECK (sent >= 0),
  hard_bounces integer NOT NULL DEFAULT 0 CHECK (hard_bounces >= 0),
  complaints integer NOT NULL DEFAULT 0 CHECK (complaints >= 0),
  PRIMARY KEY (org_id, day, subdomain)
);

ALTER TABLE comms.notice ENABLE ROW LEVEL SECURITY;
ALTER TABLE comms.notice FORCE ROW LEVEL SECURITY;
ALTER TABLE comms.delivery_attempt ENABLE ROW LEVEL SECURITY;
ALTER TABLE comms.delivery_attempt FORCE ROW LEVEL SECURITY;
ALTER TABLE comms.delivery_event ENABLE ROW LEVEL SECURITY;
ALTER TABLE comms.delivery_event FORCE ROW LEVEL SECURITY;
ALTER TABLE comms.send_job ENABLE ROW LEVEL SECURITY;
ALTER TABLE comms.send_job FORCE ROW LEVEL SECURITY;
ALTER TABLE comms.org_sender ENABLE ROW LEVEL SECURITY;
ALTER TABLE comms.org_sender FORCE ROW LEVEL SECURITY;
ALTER TABLE comms.preference_event ENABLE ROW LEVEL SECURITY;
ALTER TABLE comms.preference_event FORCE ROW LEVEL SECURITY;
ALTER TABLE comms.org_hold_event ENABLE ROW LEVEL SECURITY;
ALTER TABLE comms.org_hold_event FORCE ROW LEVEL SECURITY;
ALTER TABLE comms.send_daily_count ENABLE ROW LEVEL SECURITY;
ALTER TABLE comms.send_daily_count FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON comms.notice
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

CREATE POLICY tenant_isolation ON comms.delivery_attempt
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

CREATE POLICY tenant_isolation ON comms.delivery_event
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

CREATE POLICY tenant_isolation ON comms.send_job
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

CREATE POLICY tenant_isolation ON comms.org_sender
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

CREATE POLICY tenant_isolation ON comms.preference_event
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

CREATE POLICY tenant_isolation ON comms.org_hold_event
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

CREATE POLICY tenant_isolation ON comms.send_daily_count
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT ON comms.notice TO app_user;
GRANT SELECT, INSERT ON comms.delivery_attempt TO app_user;
GRANT SELECT, INSERT ON comms.delivery_event TO app_user;
GRANT SELECT, INSERT ON comms.preference_event TO app_user;
GRANT SELECT ON comms.org_hold_event TO app_user;

GRANT SELECT, INSERT ON comms.send_job TO app_user;
GRANT UPDATE (lane, tries, next_try_at, sealed_secret, done_at) ON comms.send_job TO app_user;

GRANT SELECT ON comms.org_sender TO app_user;
GRANT INSERT (org_id, display_name, reply_to, footer_line, support_phone, updated_at) ON comms.org_sender TO app_user;
GRANT UPDATE (display_name, reply_to, footer_line, support_phone, updated_at) ON comms.org_sender TO app_user;

GRANT SELECT, INSERT, DELETE ON comms.send_daily_count TO app_user;
GRANT UPDATE (sent, hard_bounces, complaints) ON comms.send_daily_count TO app_user;
