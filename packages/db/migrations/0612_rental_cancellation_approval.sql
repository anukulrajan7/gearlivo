-- phase: expand
-- requirements: GP-007, GP-OQ-08, WSP-024, WSP-053, WSP-054, WSP-055, STD-DB-25
-- Amendment A1: with the approval point "Cancel after reserve" on, cancelling a reserved rental first makes a pending proposal.
-- Two insert-only tables, like the deposit adjustment: the state (pending or approved) is derived from the decision row, so an approval never rewrites a proposal.
-- One decision per proposal. A solo-owner approval carries its confirmation and a reason of 10 to 200 characters (WSP-053); the command checks that
-- the approver is not the proposer unless the solo rule holds, because that rule needs the member list.

CREATE TABLE rental.cancellation_proposal (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  rental_id uuid NOT NULL,
  proposed_by uuid NOT NULL,
  policy_version integer,
  command_id uuid NOT NULL,
  proposed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  FOREIGN KEY (org_id, rental_id) REFERENCES rental.rental (org_id, id)
);

CREATE INDEX cancellation_proposal_rental_idx ON rental.cancellation_proposal (org_id, rental_id);

ALTER TABLE rental.cancellation_proposal ENABLE ROW LEVEL SECURITY;
ALTER TABLE rental.cancellation_proposal FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON rental.cancellation_proposal
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT ON rental.cancellation_proposal TO app_user;

CREATE TABLE rental.cancellation_decision (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  proposal_id uuid NOT NULL,
  decision text NOT NULL CHECK (decision IN ('approved', 'rejected')),
  decided_by uuid NOT NULL,
  solo_approval boolean NOT NULL DEFAULT false,
  solo_reason text,
  command_id uuid NOT NULL,
  decided_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  FOREIGN KEY (org_id, proposal_id) REFERENCES rental.cancellation_proposal (org_id, id),
  UNIQUE (org_id, proposal_id),
  CHECK (solo_approval = (solo_reason IS NOT NULL)),
  CHECK (solo_reason IS NULL OR char_length(solo_reason) BETWEEN 10 AND 200),
  CHECK (NOT solo_approval OR decision = 'approved')
);

ALTER TABLE rental.cancellation_decision ENABLE ROW LEVEL SECURITY;
ALTER TABLE rental.cancellation_decision FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON rental.cancellation_decision
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT ON rental.cancellation_decision TO app_user;
