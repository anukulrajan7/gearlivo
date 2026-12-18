-- phase: expand
-- requirements: RF-010, STD-DB-22
-- Money is bigint paise, but every reader is JavaScript, so an amount above 2^53 - 1 (9007199254740991) would lose precision on the way out.
-- The same cap the domain applies (MAX_LEDGER_AMOUNT_PAISE) now holds in the database for finance.charge and finance.ledger_entry.
-- Added NOT VALID then validated: the ledger forbids UPDATE, and VALIDATE only reads rows.

ALTER TABLE finance.charge ADD CONSTRAINT charge_amount_paise_max CHECK (amount_paise <= 9007199254740991) NOT VALID;
ALTER TABLE finance.charge VALIDATE CONSTRAINT charge_amount_paise_max;

ALTER TABLE finance.ledger_entry ADD CONSTRAINT ledger_entry_amount_paise_max CHECK (amount_paise <= 9007199254740991) NOT VALID;
ALTER TABLE finance.ledger_entry VALIDATE CONSTRAINT ledger_entry_amount_paise_max;
