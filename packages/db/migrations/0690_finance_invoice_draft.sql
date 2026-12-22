-- phase: expand
-- requirements: RF-044, RF-045, RF-046, RF-047, RF-048, RF-050, ADR-0009, STD-DB-20
-- Draft invoices. A draft is a snapshot, never a tax invoice: no tax column exists here on purpose (RF-048).
-- invoice_counter gives gapless numbers: the creating transaction updates the one row of its organization, so parallel creates queue on the row lock and a
-- rollback returns the number (RF-045). invoice_draft and its lines are insert-only: a changed bill is a new draft (RF-044).
-- The same charge may be on several drafts (RF-OQ-11), so charge_id is not unique across drafts.
-- invoice_document is one stored PDF per (draft, locale, template version, legal text version). The key shape is a CHECK, as in 0650.

CREATE TABLE finance.invoice_counter (
  org_id uuid NOT NULL PRIMARY KEY,
  prefix text NOT NULL DEFAULT 'INV' CHECK (prefix ~ '^[A-Z0-9-]{1,8}$'),
  last_number bigint NOT NULL DEFAULT 0 CHECK (last_number >= 0)
);

CREATE TABLE finance.invoice_draft (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  prefix text NOT NULL CHECK (prefix ~ '^[A-Z0-9-]{1,8}$'),
  number bigint NOT NULL CHECK (number > 0),
  state text NOT NULL DEFAULT 'draft' CHECK (state = 'draft'),
  customer_id uuid NOT NULL,
  rental_id uuid,
  issued_on date NOT NULL,
  snapshot jsonb NOT NULL CHECK (jsonb_typeof(snapshot) = 'object'),
  total_paise bigint NOT NULL CHECK (total_paise > 0 AND total_paise <= 9007199254740991),
  created_by uuid NOT NULL,
  command_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  UNIQUE (org_id, number),
  FOREIGN KEY (org_id, customer_id) REFERENCES customers.customer (org_id, id),
  FOREIGN KEY (org_id, rental_id) REFERENCES rental.rental (org_id, id)
);

CREATE INDEX invoice_draft_customer_idx ON finance.invoice_draft (org_id, customer_id, number DESC);
CREATE INDEX invoice_draft_rental_idx ON finance.invoice_draft (org_id, rental_id) WHERE rental_id IS NOT NULL;

CREATE TABLE finance.invoice_draft_line (
  org_id uuid NOT NULL,
  invoice_id uuid NOT NULL,
  position integer NOT NULL CHECK (position > 0),
  charge_id uuid NOT NULL,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0 AND amount_paise <= 9007199254740991),
  snapshot jsonb NOT NULL CHECK (jsonb_typeof(snapshot) = 'object'),
  PRIMARY KEY (org_id, invoice_id, position),
  UNIQUE (org_id, invoice_id, charge_id),
  FOREIGN KEY (org_id, invoice_id) REFERENCES finance.invoice_draft (org_id, id),
  FOREIGN KEY (org_id, charge_id) REFERENCES finance.charge (org_id, id)
);

CREATE INDEX invoice_draft_line_charge_idx ON finance.invoice_draft_line (org_id, charge_id);

CREATE TABLE finance.invoice_document (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL,
  locale text NOT NULL CHECK (locale IN ('en-IN', 'hi-IN', 'te-IN', 'ta-IN', 'kn-IN', 'mr-IN', 'bn-IN')),
  template_version text NOT NULL CHECK (template_version ~ '^[a-z0-9-]{1,40}$'),
  legal_text_version text NOT NULL CHECK (legal_text_version ~ '^[a-z0-9-]{1,40}$'),
  storage_key text NOT NULL,
  sha256 bytea NOT NULL CHECK (octet_length(sha256) = 32),
  byte_size bigint NOT NULL CHECK (byte_size > 0),
  rendered_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  UNIQUE (org_id, invoice_id, locale, template_version, legal_text_version),
  FOREIGN KEY (org_id, invoice_id) REFERENCES finance.invoice_draft (org_id, id),
  CHECK (storage_key = 'org/' || org_id::text || '/invoices/' || invoice_id::text || '/' || locale || '/' || template_version || '_' || legal_text_version || '.pdf')
);

ALTER TABLE finance.invoice_counter ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.invoice_counter FORCE ROW LEVEL SECURITY;
ALTER TABLE finance.invoice_draft ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.invoice_draft FORCE ROW LEVEL SECURITY;
ALTER TABLE finance.invoice_draft_line ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.invoice_draft_line FORCE ROW LEVEL SECURITY;
ALTER TABLE finance.invoice_document ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.invoice_document FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON finance.invoice_counter
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

CREATE POLICY tenant_isolation ON finance.invoice_draft
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

CREATE POLICY tenant_isolation ON finance.invoice_draft_line
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

CREATE POLICY tenant_isolation ON finance.invoice_document
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE ON finance.invoice_counter TO app_user;
GRANT SELECT, INSERT ON finance.invoice_draft TO app_user;
GRANT SELECT, INSERT ON finance.invoice_draft_line TO app_user;
GRANT SELECT, INSERT ON finance.invoice_document TO app_user;
