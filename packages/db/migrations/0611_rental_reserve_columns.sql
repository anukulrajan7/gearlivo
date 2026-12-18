-- phase: expand
-- requirements: GP-004, GP-006, GP-036, GP-056, RF-016, CAT-019, ADR-0001
-- Columns that rental.reserve and rental.cancel fill. All are nullable or defaulted, so rows made before this migration stay valid.
-- terms_version pins the platform terms template at reserve (GP-036). total_paise and expected_deposit_paise are the snapshot totals of RF-016.
-- line_no keeps the order of the draft lines, so the preview hash (which covers the lines in order) is the same at reserve as at createDraft.
-- reservation_asset_status_idx serves the availability query (GP-006, GP-039, CAT-019), which uses the same daterange expression as the constraint.

ALTER TABLE rental.rental
  ADD COLUMN terms_version text CHECK (terms_version IS NULL OR char_length(terms_version) BETWEEN 1 AND 64),
  ADD COLUMN total_paise bigint CHECK (total_paise >= 0),
  ADD COLUMN expected_deposit_paise bigint CHECK (expected_deposit_paise >= 0),
  ADD COLUMN reserved_at timestamptz,
  ADD COLUMN reserved_by uuid,
  ADD COLUMN cancelled_at timestamptz,
  ADD COLUMN cancelled_by uuid;

ALTER TABLE rental.rental_line
  ADD COLUMN line_no integer NOT NULL DEFAULT 0 CHECK (line_no >= 0);

CREATE INDEX reservation_asset_status_idx ON rental.reservation (org_id, asset_id, status);
