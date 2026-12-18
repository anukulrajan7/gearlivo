-- phase: expand
-- requirements: RF-018, RF-021, RF-022, RF-023, RF-025, RF-026, RF-028, RF-029, STD-DB-20, STD-DB-22
-- finance.charge (RF-022): the amount owed for one rental. A charge is created 'proposed' or, under approval policy and for rent, straight 'posted'
-- (RF-023, RF-018). The ledger entry that bills it is finance.ledger_entry type 'charge_posted' (0571); this table holds the workflow state.
-- Every charge names a rental (NOT NULL) and takes its customer from that rental (trigger below). Money is bigint paise with a CHECK (STD-DB-22).
-- No DELETE grant. UPDATE is granted only on the decision columns, and a trigger allows exactly proposed -> posted | rejected and posted -> reversed.
-- discrepancy_id, finding_id, action_id, billing_period_id and tax_invoice_id are plain uuids: their tables land with S2-T8, S2-T9 and the Wave 7 specs.
-- Natural keys (RF-019): one rent charge per rental line (monthly periods carry billing_period_id and are exempt until recurring billing lands),
-- and one live (proposed or posted) charge per discrepancy or finding (RF-025).

CREATE TABLE finance.charge (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  rental_id uuid NOT NULL,
  customer_id uuid NOT NULL,
  rental_line_id uuid,
  kind text NOT NULL CHECK (kind IN ('rent', 'extension', 'late_fee', 'damage', 'missing_accessory', 'service', 'tax')),
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  estimate_paise bigint CHECK (estimate_paise > 0),
  amount_reason text CHECK (amount_reason IN ('partial_waiver', 'grace_given', 'extra_damage', 'other')),
  effective_from date NOT NULL,
  state text NOT NULL CHECK (state IN ('proposed', 'posted', 'rejected', 'reversed')),
  discrepancy_id uuid,
  finding_id uuid,
  action_id uuid,
  billing_period_id uuid,
  tax_invoice_id uuid,
  proposed_by uuid,
  approver_type text CHECK (approver_type IN ('user', 'system')),
  decided_by uuid,
  decided_at timestamptz,
  decision_reason text CHECK (decision_reason <> ''),
  self_approved boolean NOT NULL DEFAULT false,
  solo_reason text,
  approval_policy_version integer,
  approval_evaluation jsonb,
  command_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  FOREIGN KEY (org_id, customer_id) REFERENCES customers.customer (org_id, id),
  FOREIGN KEY (org_id, rental_id) REFERENCES rental.rental (org_id, id),
  FOREIGN KEY (org_id, rental_id, rental_line_id) REFERENCES rental.rental_line (org_id, rental_id, id),
  CHECK (kind <> 'late_fee' OR rental_line_id IS NOT NULL),
  CHECK (kind NOT IN ('damage', 'missing_accessory') OR discrepancy_id IS NOT NULL OR finding_id IS NOT NULL),
  CHECK ((kind = 'tax') = (tax_invoice_id IS NOT NULL)),
  CHECK (kind <> 'tax' OR approver_type IS NOT DISTINCT FROM 'system'),
  CHECK ((state = 'proposed') = (decided_at IS NULL)),
  CHECK (state IN ('proposed', 'rejected') OR approver_type IS NOT NULL),
  CHECK (proposed_by IS NOT NULL OR approver_type IS NOT DISTINCT FROM 'system'),
  CHECK (estimate_paise IS NULL OR estimate_paise = amount_paise OR amount_reason IS NOT NULL),
  CHECK (self_approved = (solo_reason IS NOT NULL)),
  CHECK (solo_reason IS NULL OR char_length(solo_reason) BETWEEN 10 AND 200)
);

CREATE UNIQUE INDEX charge_one_rent_per_line ON finance.charge (org_id, rental_line_id) WHERE kind = 'rent' AND billing_period_id IS NULL;
CREATE UNIQUE INDEX charge_one_live_per_discrepancy ON finance.charge (org_id, discrepancy_id) WHERE discrepancy_id IS NOT NULL AND state IN ('proposed', 'posted');
CREATE UNIQUE INDEX charge_one_live_per_finding ON finance.charge (org_id, finding_id) WHERE finding_id IS NOT NULL AND state IN ('proposed', 'posted');
CREATE INDEX charge_rental_idx ON finance.charge (org_id, rental_id, created_at);
CREATE INDEX charge_customer_idx ON finance.charge (org_id, customer_id, created_at);
CREATE INDEX charge_proposed_idx ON finance.charge (org_id, created_at) WHERE state = 'proposed';

ALTER TABLE finance.charge ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.charge FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON finance.charge
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT ON finance.charge TO app_user;
GRANT UPDATE (state, approver_type, decided_by, decided_at, decision_reason, self_approved, solo_reason, updated_at) ON finance.charge TO app_user;

CREATE FUNCTION finance.charge_insert_guard() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM rental.rental r WHERE r.org_id = NEW.org_id AND r.id = NEW.rental_id AND r.customer_id = NEW.customer_id) THEN
    RAISE EXCEPTION 'a charge takes its customer from its rental (RF-022)' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;

-- AFTER INSERT so the row-level security check on org_id runs first and a cross-organization insert is refused as such.
CREATE TRIGGER charge_insert_guard AFTER INSERT ON finance.charge
  FOR EACH ROW EXECUTE FUNCTION finance.charge_insert_guard();

CREATE FUNCTION finance.charge_update_guard() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'charges are never deleted (RF-017)' USING ERRCODE = '42501';
  END IF;
  IF NOT ((OLD.state = 'proposed' AND NEW.state IN ('posted', 'rejected')) OR (OLD.state = 'posted' AND NEW.state = 'reversed')) THEN
    RAISE EXCEPTION 'charge state cannot go from % to % (RF-026, RF-027, RF-028)', OLD.state, NEW.state USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER charge_update_guard BEFORE UPDATE OR DELETE ON finance.charge
  FOR EACH ROW EXECUTE FUNCTION finance.charge_update_guard();
