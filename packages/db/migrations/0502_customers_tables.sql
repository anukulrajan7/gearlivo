-- phase: expand
-- requirements: CUR-001, CUR-003, CUR-004, CUR-006, CUR-007, CUR-013, CUR-014, CUR-021, CUR-028, CUR-032, CUR-048, STD-DB-04, STD-DB-20
-- Column names follow the CUR requirement text; the customers spec has no table list, so the shapes here are the founder-review choices.
-- No DELETE grant anywhere: no command deletes a customer, address or recipient (CUR-006). An address is retired with retired_at (CUR-004).
-- contact_version and contact_event are insert-only (CUR-013): app_user has SELECT and INSERT only. The privacy procedure of CUR-034 runs
-- outside app_user (an owner-run, audited function added with the privacy task), which is the only exception CUR-013 allows.
-- A contact version belongs to a customer's billing contact or to a recipient (owner_kind, owner_id). The pair is checked by the command,
-- not by a foreign key, because one column cannot reference two tables. Vendor contacts (CUR-046) are v1.x and add a third owner_kind later.
-- The active and pending-verification versions are derived from contact_event (CUR-014); the verification code itself (hash, attempts, expiry) is a mutable
-- row that S2-T1 adds; no code or code hash is stored here (CUR-016).
-- legal_name_key is the normalized legal name (case, spacing and punctuation ignored) built in packages/domain for the CUR-003 duplicate warning.

CREATE TABLE customers.customer (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  legal_name text NOT NULL CHECK (char_length(legal_name) BETWEEN 1 AND 200),
  legal_name_key text NOT NULL CHECK (legal_name_key <> ''),
  gstin text CHECK (gstin ~ '^[0-9A-Z]{15}$'),
  billing_address_lines text,
  billing_city text,
  billing_state text,
  billing_pin text CHECK (billing_pin ~ '^[0-9]{6}$'),
  row_version integer NOT NULL DEFAULT 1 CHECK (row_version >= 1),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  CHECK (billing_address_lines IS NULL OR billing_state IS NOT NULL)
);

CREATE INDEX customer_name_key_idx ON customers.customer (org_id, legal_name_key);

ALTER TABLE customers.customer ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers.customer FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON customers.customer
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE ON customers.customer TO app_user;

CREATE TABLE customers.customer_address (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL,
  label text NOT NULL CHECK (char_length(label) BETWEEN 1 AND 60),
  lines text NOT NULL CHECK (lines <> ''),
  city text NOT NULL CHECK (city <> ''),
  state text NOT NULL CHECK (state <> ''),
  pin text NOT NULL CHECK (pin ~ '^[0-9]{6}$'),
  retired_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  FOREIGN KEY (org_id, customer_id) REFERENCES customers.customer (org_id, id)
);

CREATE INDEX customer_address_customer_idx ON customers.customer_address (org_id, customer_id);

ALTER TABLE customers.customer_address ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers.customer_address FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON customers.customer_address
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE ON customers.customer_address TO app_user;

-- email_enabled and opted_out_notice_types are the channel preferences of CUR-028. They stay when the contact version changes.
CREATE TABLE customers.recipient (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL,
  employee_id text CHECK (employee_id IS NULL OR employee_id <> ''),
  delivery_address_id uuid,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  email_enabled boolean NOT NULL DEFAULT true,
  opted_out_notice_types text[] NOT NULL DEFAULT '{}',
  row_version integer NOT NULL DEFAULT 1 CHECK (row_version >= 1),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  FOREIGN KEY (org_id, customer_id) REFERENCES customers.customer (org_id, id),
  FOREIGN KEY (org_id, delivery_address_id) REFERENCES customers.customer_address (org_id, id)
);

CREATE INDEX recipient_customer_idx ON customers.recipient (org_id, customer_id);
CREATE UNIQUE INDEX recipient_active_employee_id_key ON customers.recipient (org_id, customer_id, employee_id)
  WHERE status = 'active' AND employee_id IS NOT NULL;

ALTER TABLE customers.recipient ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers.recipient FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON customers.recipient
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE ON customers.recipient TO app_user;

CREATE TABLE customers.contact_version (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  seq bigint GENERATED ALWAYS AS IDENTITY,
  owner_kind text NOT NULL CHECK (owner_kind IN ('customer', 'recipient')),
  owner_id uuid NOT NULL,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 200),
  email text NOT NULL CHECK (email <> ''),
  phone text,
  verification_method text CHECK (verification_method IN ('code', 'carried')),
  proposed_by uuid NOT NULL,
  command_id uuid NOT NULL,
  proposed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  UNIQUE (org_id, command_id, owner_id)
);

CREATE INDEX contact_version_owner_idx ON customers.contact_version (org_id, owner_kind, owner_id, seq);

ALTER TABLE customers.contact_version ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers.contact_version FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON customers.contact_version
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT ON customers.contact_version TO app_user;

CREATE TABLE customers.contact_event (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  seq bigint GENERATED ALWAYS AS IDENTITY,
  contact_version_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('proposed', 'verified', 'superseded', 'cancelled', 'expired', 'erased')),
  actor_id uuid,
  command_id uuid,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  FOREIGN KEY (org_id, contact_version_id) REFERENCES customers.contact_version (org_id, id),
  UNIQUE (org_id, contact_version_id, kind)
);

CREATE INDEX contact_event_version_idx ON customers.contact_event (org_id, contact_version_id, seq);

ALTER TABLE customers.contact_event ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers.contact_event FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON customers.contact_event
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT ON customers.contact_event TO app_user;
