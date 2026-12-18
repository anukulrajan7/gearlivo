-- phase: expand
-- requirements: GP-035, GP-036, GP-037, DS-060, ADR-0009, STD-DB-20
-- The contract PDF of a rental, one row per (rental, terms version). The file is in object storage under org/<org_id>/contracts/<rental_id>/<terms_version>.pdf;
-- the row holds the key, the SHA-256 and size of the stored bytes and the hash of the data snapshot that was rendered. The key shape is a CHECK, so a row
-- cannot point into another organization's prefix. Insert-only: no UPDATE and no DELETE grant, so an issued contract is immutable (GP-036).
-- The unique key makes a repeated render job a no-op (GP-037). A new revision for a changed acceptance state (GP-037) needs a revision column; that comes with the acceptance data.

CREATE TABLE rental.contract_document (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  rental_id uuid NOT NULL,
  terms_version text NOT NULL CHECK (terms_version ~ '^[a-z0-9-]{1,40}$'),
  storage_key text NOT NULL,
  sha256 bytea NOT NULL CHECK (octet_length(sha256) = 32),
  snapshot_hash bytea NOT NULL CHECK (octet_length(snapshot_hash) = 32),
  byte_size bigint NOT NULL CHECK (byte_size > 0),
  rendered_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  UNIQUE (org_id, rental_id, terms_version),
  FOREIGN KEY (org_id, rental_id) REFERENCES rental.rental (org_id, id),
  CHECK (storage_key = 'org/' || org_id::text || '/contracts/' || rental_id::text || '/' || terms_version || '.pdf')
);

ALTER TABLE rental.contract_document ENABLE ROW LEVEL SECURITY;
ALTER TABLE rental.contract_document FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON rental.contract_document
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT ON rental.contract_document TO app_user;
