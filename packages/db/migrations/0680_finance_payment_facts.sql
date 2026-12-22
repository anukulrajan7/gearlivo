-- phase: expand
-- requirements: RF-030, RF-032, RF-036, RF-053, STD-DB-20
-- Facts a money entry carries besides its amount. All columns are nullable and are written once, at INSERT: finance.ledger_entry stays append-only (0530).
-- received_on: the org date the money was received (RF-030). posted_on (0571) stays the date that drives ranges and month totals (RF-040).
-- duplicate_of_entry_id: the earlier entry with the same method and reference that the caller acknowledged (RF-032).
-- The expression index finds an earlier entry whatever spacing or case it was typed in: deposit references (GP-029) are stored as typed.
-- finance.charge.note is the optional note of the proposal (RF-S07). No UPDATE grant is added for it.

ALTER TABLE finance.ledger_entry
  ADD COLUMN received_on date,
  ADD COLUMN note text CHECK (char_length(note) BETWEEN 1 AND 200),
  ADD COLUMN duplicate_of_entry_id uuid,
  ADD CONSTRAINT ledger_entry_received_on_payment CHECK (received_on IS NULL OR type = 'payment_recorded') NOT VALID,
  ADD CONSTRAINT ledger_entry_duplicate_payment CHECK (duplicate_of_entry_id IS NULL OR type = 'payment_recorded') NOT VALID,
  ADD CONSTRAINT ledger_entry_duplicate_fk FOREIGN KEY (org_id, duplicate_of_entry_id) REFERENCES finance.ledger_entry (org_id, id) NOT VALID;

ALTER TABLE finance.ledger_entry VALIDATE CONSTRAINT ledger_entry_received_on_payment;
ALTER TABLE finance.ledger_entry VALIDATE CONSTRAINT ledger_entry_duplicate_payment;
ALTER TABLE finance.ledger_entry VALIDATE CONSTRAINT ledger_entry_duplicate_fk;

-- STD-DB-34 asks for CONCURRENTLY, but the runner wraps every file in one transaction, where Postgres refuses it. The ledger holds no production rows yet.

CREATE INDEX ledger_entry_reference_idx ON finance.ledger_entry (org_id, payment_method, upper(regexp_replace(payment_reference, '\s', '', 'g')))
  WHERE payment_reference IS NOT NULL;

ALTER TABLE finance.charge ADD COLUMN note text CHECK (char_length(note) BETWEEN 1 AND 200);
