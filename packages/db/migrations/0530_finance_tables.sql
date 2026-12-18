-- phase: expand
-- requirements: RF-001, RF-003, RF-005, RF-017, RF-028, GP-029, GP-030, GP-031, GP-032, GP-033, STD-DB-20, STD-DB-21, STD-DB-22
-- Money. All amounts are bigint paise with a CHECK (STD-DB-22). Nothing here is published to devices: ledger reads stay online (RF-043).
-- finance.ledger_entry is APPEND-ONLY (RF-017, GP-033): app_user has SELECT and INSERT only; UPDATE and DELETE are not granted, and a trigger
-- rejects them for any other role that is not a superuser (STD-DB-20). A correction is a 'reversal' entry that points at the entry it reverses.
-- amount_paise is always greater than 0; the entry type decides the sign (RF-017). One reversal per entry is a unique index (RF-028, ALREADY_REVERSED).
-- deposit_adjustment and deposit_adjustment_decision are two insert-only tables, so an approval never rewrites a proposal (GP-031). The state of an
-- adjustment (pending, approved, rejected) is derived from the decision row. Concurrent deposit commands are serialised by locking the rental row (GP-032).
-- The charge table (RF-022) and its proposed -> posted workflow belong to S2-T2; ledger_entry.charge_id is a plain uuid until that table exists.
-- price_policy (RF-001..005): one UPDATE is allowed on a row, setting effective_to from NULL to a date, and only that column is granted (RF-005).
-- RF-003: window overlap is an exclusion constraint per org, model and basis (needs btree_gist, 0500). A NULL effective_to means open-ended.

CREATE TABLE finance.price_policy (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  model_id uuid NOT NULL,
  rate_basis text NOT NULL CHECK (rate_basis IN ('daily', 'weekly', 'monthly')),
  rate_paise bigint NOT NULL CHECK (rate_paise > 0),
  expected_deposit_paise bigint CHECK (expected_deposit_paise >= 0),
  late_fee_bp integer NOT NULL DEFAULT 10000 CHECK (late_fee_bp BETWEEN 0 AND 30000),
  effective_from date NOT NULL,
  effective_to date,
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  FOREIGN KEY (org_id, model_id) REFERENCES catalog.model (org_id, id),
  CHECK (effective_to IS NULL OR effective_to >= effective_from),
  CONSTRAINT price_policy_no_window_overlap EXCLUDE USING gist (
    org_id WITH =,
    model_id WITH =,
    rate_basis WITH =,
    daterange(effective_from, effective_to, '[]') WITH &&
  )
);

CREATE INDEX price_policy_lookup_idx ON finance.price_policy (org_id, model_id, rate_basis, effective_from);

ALTER TABLE finance.price_policy ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.price_policy FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON finance.price_policy
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT ON finance.price_policy TO app_user;

GRANT UPDATE (effective_to) ON finance.price_policy TO app_user;

CREATE FUNCTION finance.price_policy_guard() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'price_policy rows are never deleted (RF-005)' USING ERRCODE = '42501';
  END IF;
  IF OLD.effective_to IS NOT NULL
     OR NEW.effective_to IS NULL
     OR (NEW.org_id, NEW.id, NEW.model_id, NEW.rate_basis, NEW.rate_paise, NEW.expected_deposit_paise, NEW.late_fee_bp, NEW.effective_from, NEW.version, NEW.created_by, NEW.created_at)
        IS DISTINCT FROM (OLD.org_id, OLD.id, OLD.model_id, OLD.rate_basis, OLD.rate_paise, OLD.expected_deposit_paise, OLD.late_fee_bp, OLD.effective_from, OLD.version, OLD.created_by, OLD.created_at)
  THEN
    RAISE EXCEPTION 'price_policy allows one update: effective_to from NULL to a date (RF-005)' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER price_policy_guard BEFORE UPDATE OR DELETE ON finance.price_policy
  FOR EACH ROW EXECUTE FUNCTION finance.price_policy_guard();

CREATE TABLE finance.ledger_entry (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  seq bigint GENERATED ALWAYS AS IDENTITY,
  type text NOT NULL CHECK (type IN ('deposit_held', 'deposit_released', 'deposit_adjusted', 'charge_posted', 'payment_recorded', 'reversal')),
  charge_kind text CHECK (charge_kind IN ('rent', 'extension', 'late_fee', 'damage', 'missing_accessory', 'service', 'tax')),
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  customer_id uuid NOT NULL,
  rental_id uuid,
  rental_line_id uuid,
  charge_id uuid,
  effective_from date,
  payment_method text CHECK (payment_method IN ('upi', 'neft', 'cash', 'cheque')),
  payment_reference text,
  reverses_entry_id uuid,
  reason_code text CHECK (reason_code <> ''),
  actor_type text NOT NULL DEFAULT 'user' CHECK (actor_type IN ('user', 'system')),
  actor_id uuid,
  command_id uuid NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  FOREIGN KEY (org_id, customer_id) REFERENCES customers.customer (org_id, id),
  FOREIGN KEY (org_id, rental_id) REFERENCES rental.rental (org_id, id),
  FOREIGN KEY (org_id, rental_id, rental_line_id) REFERENCES rental.rental_line (org_id, rental_id, id),
  FOREIGN KEY (org_id, reverses_entry_id) REFERENCES finance.ledger_entry (org_id, id),
  CHECK ((type = 'reversal') = (reverses_entry_id IS NOT NULL)),
  CHECK (type <> 'reversal' OR reason_code IS NOT NULL),
  CHECK ((type = 'charge_posted') = (charge_kind IS NOT NULL)),
  CHECK (type NOT IN ('deposit_held', 'deposit_released', 'deposit_adjusted') OR (rental_id IS NOT NULL AND rental_line_id IS NOT NULL)),
  CHECK (type <> 'charge_posted' OR (rental_id IS NOT NULL AND effective_from IS NOT NULL)),
  CHECK (type <> 'payment_recorded' OR payment_method IS NOT NULL),
  CHECK (actor_type = 'system' OR actor_id IS NOT NULL)
);

CREATE UNIQUE INDEX ledger_entry_one_reversal_key ON finance.ledger_entry (org_id, reverses_entry_id) WHERE reverses_entry_id IS NOT NULL;
CREATE INDEX ledger_entry_rental_idx ON finance.ledger_entry (org_id, rental_id, seq);
CREATE INDEX ledger_entry_customer_idx ON finance.ledger_entry (org_id, customer_id, seq);

ALTER TABLE finance.ledger_entry ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.ledger_entry FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON finance.ledger_entry
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT ON finance.ledger_entry TO app_user;

CREATE FUNCTION finance.append_only_guard() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION '% on %.% is not allowed: the table is append-only (RF-017, STD-DB-20)', TG_OP, TG_TABLE_SCHEMA, TG_TABLE_NAME USING ERRCODE = '42501';
END
$$;

CREATE TRIGGER ledger_entry_append_only BEFORE UPDATE OR DELETE ON finance.ledger_entry
  FOR EACH ROW EXECUTE FUNCTION finance.append_only_guard();

CREATE TABLE finance.deposit_adjustment (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  rental_id uuid NOT NULL,
  rental_line_id uuid NOT NULL,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  reason_code text NOT NULL CHECK (reason_code <> ''),
  discrepancy_id uuid,
  finding_id uuid,
  proposed_by uuid NOT NULL,
  command_id uuid NOT NULL,
  proposed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  FOREIGN KEY (org_id, rental_id, rental_line_id) REFERENCES rental.rental_line (org_id, rental_id, id),
  CHECK (discrepancy_id IS NOT NULL OR finding_id IS NOT NULL)
);

CREATE INDEX deposit_adjustment_rental_idx ON finance.deposit_adjustment (org_id, rental_id);

ALTER TABLE finance.deposit_adjustment ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.deposit_adjustment FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON finance.deposit_adjustment
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT ON finance.deposit_adjustment TO app_user;

-- decided_by differs from the proposer except under the solo-owner exception (GP-031, WSP-053..055). That rule needs both tables, so the command checks it;
-- the CHECK here only makes sure a solo approval always carries its confirmation and a reason of 10 to 200 characters.
CREATE TABLE finance.deposit_adjustment_decision (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  adjustment_id uuid NOT NULL,
  decision text NOT NULL CHECK (decision IN ('approved', 'rejected')),
  decided_by uuid NOT NULL,
  solo_approval boolean NOT NULL DEFAULT false,
  solo_reason text,
  ledger_entry_id uuid,
  command_id uuid NOT NULL,
  decided_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  FOREIGN KEY (org_id, adjustment_id) REFERENCES finance.deposit_adjustment (org_id, id),
  FOREIGN KEY (org_id, ledger_entry_id) REFERENCES finance.ledger_entry (org_id, id),
  UNIQUE (org_id, adjustment_id),
  CHECK ((decision = 'approved') = (ledger_entry_id IS NOT NULL)),
  CHECK (solo_approval = (solo_reason IS NOT NULL)),
  CHECK (solo_reason IS NULL OR char_length(solo_reason) BETWEEN 10 AND 200),
  CHECK (NOT solo_approval OR decision = 'approved')
);

ALTER TABLE finance.deposit_adjustment_decision ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.deposit_adjustment_decision FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON finance.deposit_adjustment_decision
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT ON finance.deposit_adjustment_decision TO app_user;
