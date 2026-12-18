-- phase: expand
-- requirements: RF-017, RF-018, RF-019, RF-028, RF-033, RF-040, STD-DB-20
-- Posting rules for finance.ledger_entry on top of 0530 (the table stays append-only; this only adds columns, indexes and INSERT triggers).
-- source + idempotency_key (RF-033): unique per organization, so a repeated command or a later provider callback cannot post twice.
-- charge_id now points at finance.charge, and a charge is billed by exactly one 'charge_posted' entry (RF-026).
-- posted_on (RF-040, Appendix B): the organization-timezone calendar date of occurred_at, filled by a trigger so no writer can forget it or get it wrong.
-- It is added nullable with a NOT VALID check: the append-only trigger forbids a backfill, and every row written from now on carries the date.
-- A reversal (RF-028, RF-059) points at a non-reversal entry of the same customer and never exceeds its amount. One reversal per entry is already unique (0530).

ALTER TABLE finance.ledger_entry ADD COLUMN source text NOT NULL DEFAULT 'manual' CHECK (source <> '');
ALTER TABLE finance.ledger_entry ADD COLUMN idempotency_key text CHECK (idempotency_key <> '');
ALTER TABLE finance.ledger_entry ADD COLUMN posted_on date;
ALTER TABLE finance.ledger_entry ADD CONSTRAINT ledger_entry_posted_on_set CHECK (posted_on IS NOT NULL) NOT VALID;
ALTER TABLE finance.ledger_entry ADD CONSTRAINT ledger_entry_charge_fk FOREIGN KEY (org_id, charge_id) REFERENCES finance.charge (org_id, id);

CREATE UNIQUE INDEX ledger_entry_idempotency_key ON finance.ledger_entry (org_id, source, idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE UNIQUE INDEX ledger_entry_one_posting_per_charge ON finance.ledger_entry (org_id, charge_id) WHERE type = 'charge_posted';
CREATE INDEX ledger_entry_posted_on_idx ON finance.ledger_entry (org_id, customer_id, posted_on);

CREATE FUNCTION finance.ledger_entry_posted_on() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  zone text;
BEGIN
  SELECT o.timezone INTO zone FROM identity.organization o WHERE o.org_id = NEW.org_id;
  NEW.posted_on := (NEW.occurred_at AT TIME ZONE COALESCE(zone, 'UTC'))::date;
  RETURN NEW;
END
$$;

CREATE TRIGGER ledger_entry_posted_on BEFORE INSERT ON finance.ledger_entry
  FOR EACH ROW EXECUTE FUNCTION finance.ledger_entry_posted_on();

CREATE FUNCTION finance.ledger_reversal_guard() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  original finance.ledger_entry%ROWTYPE;
BEGIN
  SELECT * INTO original FROM finance.ledger_entry e WHERE e.org_id = NEW.org_id AND e.id = NEW.reverses_entry_id;
  IF original.type = 'reversal' THEN
    RAISE EXCEPTION 'a reversal cannot be reversed (RF-028)' USING ERRCODE = '23514';
  END IF;
  -- A missing original (NULL or unknown reverses_entry_id): nothing to compare, the CHECK on type/reverses_entry_id or the foreign key rejects the row.
  IF original.id IS NULL THEN
    RETURN NEW;
  END IF;
  IF original.rental_id IS DISTINCT FROM NEW.rental_id THEN
    RAISE EXCEPTION 'a reversal belongs to the rental of the entry it reverses (RF-028)' USING ERRCODE = '23514';
  END IF;
  IF original.customer_id <> NEW.customer_id THEN
    RAISE EXCEPTION 'a reversal belongs to the customer of the entry it reverses (RF-028)' USING ERRCODE = '23514';
  END IF;
  IF NEW.amount_paise > original.amount_paise THEN
    RAISE EXCEPTION 'a reversal cannot exceed the entry it reverses (RF-059)' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER ledger_reversal_guard BEFORE INSERT ON finance.ledger_entry
  FOR EACH ROW WHEN (NEW.type = 'reversal') EXECUTE FUNCTION finance.ledger_reversal_guard();
