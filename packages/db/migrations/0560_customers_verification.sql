-- phase: expand
-- requirements: CUR-015, CUR-016, CUR-017, CUR-028, STD-DB-04, STD-DB-20
-- CUR-028: channel preferences live on the billing contact (the customer row), as they already do on the recipient row. They stay when a contact version changes.
-- CUR-016, CUR-017: a verification code is mutable state (attempts, used, invalidated), so it is not part of the insert-only contact_version / contact_event pair.
-- Only a salted SHA-256 of the code is stored, never the code. One row per issued code; a resend invalidates the previous live row and inserts a new one,
-- so the number of rows for a version is also the resend counter (1 first code + at most 3 resends).
-- At most one live code per version (partial unique index). app_user may change only attempts, used_at and invalidated_at; nothing is deleted.

ALTER TABLE customers.customer
  ADD COLUMN email_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN opted_out_notice_types text[] NOT NULL DEFAULT '{}';

CREATE TABLE customers.verification_code (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  contact_version_id uuid NOT NULL,
  salt text NOT NULL CHECK (salt <> ''),
  code_hash text NOT NULL CHECK (code_hash ~ '^[0-9a-f]{64}$'),
  issued_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  used_at timestamptz,
  invalidated_at timestamptz,
  command_id uuid NOT NULL,
  PRIMARY KEY (org_id, id),
  FOREIGN KEY (org_id, contact_version_id) REFERENCES customers.contact_version (org_id, id),
  UNIQUE (org_id, contact_version_id, command_id),
  CHECK (expires_at > issued_at)
);

CREATE INDEX verification_code_version_idx ON customers.verification_code (org_id, contact_version_id, issued_at);
CREATE UNIQUE INDEX verification_code_live_key ON customers.verification_code (org_id, contact_version_id)
  WHERE used_at IS NULL AND invalidated_at IS NULL;

ALTER TABLE customers.verification_code ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers.verification_code FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON customers.verification_code
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT ON customers.verification_code TO app_user;
GRANT UPDATE (attempts, used_at, invalidated_at) ON customers.verification_code TO app_user;
