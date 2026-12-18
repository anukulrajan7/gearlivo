-- phase: expand
-- requirements: GP-001, GP-003, GP-004, GP-005, GP-008, GP-024, GP-056, RF-016, CUR-011, ADR-0001, STD-DB-23, STD-DB-25
-- Rentals, their lines and the reservations that hold units. Dates are calendar dates in the organization timezone (STD-DB-23); no instants here.
-- No DELETE grant: a draft that is dropped is cancelled, never deleted (CUR-006 style history; GP-007). Lines of a draft are edited by the
-- rental commands of S2-T6; if a draft line must be removed, that task adds a narrow DELETE grant with its own test.
-- rental.status and rental_line.status use the values of _vocabulary.md section 6 (GP-008). Status is derived by the command from line milestones, not by a trigger yet.
-- rental_line carries the price snapshot of RF-016 (policy id, rate, basis, periods, late_fee_bp, expected deposit). The snapshot columns are set at reserve.
-- schedule_rule, anchor_on and period_count are for monthly lines (RF-016); monthly lines are deferred in slice 2, so they stay NULL.
-- ADR-0001 (accepted 2026-12-18, Option C) with the review's five build points: the exclusion constraint below is not deferrable and
-- org_id leads it. It guards INSERT and UPDATE of the period, so an extension that moves end_on into the next renter's range fails with 23P01 too.
-- The range is daterange(start_on, end_on, '[]'), the same set of days as [start_on, end_on + 1): a rental of 1-3 Nov blocks 1, 2 and 3 Nov
-- and the next renter can start on 4 Nov. Same-day turnaround is a conflict until hourly rentals (tstzrange, ADR-0001 "Revisit when").
-- Availability queries must use this same expression. Lock order for multi-line reserves (insert sorted by asset_id) is the command's job (S2-T6).

CREATE TABLE rental.rental (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'reserved', 'active', 'partially_returned', 'completed', 'cancelled')),
  rate_basis text NOT NULL CHECK (rate_basis IN ('daily', 'weekly', 'monthly')),
  start_on date NOT NULL,
  end_on date NOT NULL,
  preview_hash text,
  row_version integer NOT NULL DEFAULT 1 CHECK (row_version >= 1),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  FOREIGN KEY (org_id, customer_id) REFERENCES customers.customer (org_id, id),
  CHECK (end_on >= start_on)
);

CREATE INDEX rental_customer_idx ON rental.rental (org_id, customer_id, created_at DESC);
CREATE INDEX rental_status_idx ON rental.rental (org_id, status);

ALTER TABLE rental.rental ENABLE ROW LEVEL SECURITY;
ALTER TABLE rental.rental FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON rental.rental
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE ON rental.rental TO app_user;

CREATE TABLE rental.rental_line (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  rental_id uuid NOT NULL,
  asset_id uuid NOT NULL,
  recipient_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved', 'out', 'returned', 'released')),
  start_on date NOT NULL,
  end_on date NOT NULL,
  policy_id uuid,
  rate_basis text CHECK (rate_basis IN ('daily', 'weekly', 'monthly')),
  rate_paise bigint CHECK (rate_paise > 0),
  billable_periods integer CHECK (billable_periods >= 1),
  late_fee_bp integer CHECK (late_fee_bp BETWEEN 0 AND 30000),
  expected_deposit_paise bigint CHECK (expected_deposit_paise >= 0),
  schedule_rule text CHECK (schedule_rule = 'monthly_anchor_v1'),
  anchor_on date,
  period_count integer CHECK (period_count >= 1),
  dispatched_at timestamptz,
  returned_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  FOREIGN KEY (org_id, rental_id) REFERENCES rental.rental (org_id, id),
  FOREIGN KEY (org_id, asset_id) REFERENCES catalog.asset_unit (org_id, id),
  FOREIGN KEY (org_id, recipient_id) REFERENCES customers.recipient (org_id, id),
  UNIQUE (org_id, rental_id, id),
  CHECK (end_on >= start_on)
);

CREATE INDEX rental_line_rental_idx ON rental.rental_line (org_id, rental_id);
CREATE INDEX rental_line_asset_idx ON rental.rental_line (org_id, asset_id);
CREATE INDEX rental_line_recipient_idx ON rental.rental_line (org_id, recipient_id);

ALTER TABLE rental.rental_line ENABLE ROW LEVEL SECURITY;
ALTER TABLE rental.rental_line FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON rental.rental_line
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE ON rental.rental_line TO app_user;

CREATE TABLE rental.reservation (
  org_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  rental_id uuid NOT NULL,
  rental_line_id uuid NOT NULL,
  asset_id uuid NOT NULL,
  start_on date NOT NULL,
  end_on date NOT NULL,
  status text NOT NULL DEFAULT 'held' CHECK (status IN ('held', 'active', 'ended', 'released')),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (org_id, id),
  FOREIGN KEY (org_id, rental_id, rental_line_id) REFERENCES rental.rental_line (org_id, rental_id, id),
  FOREIGN KEY (org_id, asset_id) REFERENCES catalog.asset_unit (org_id, id),
  CHECK (end_on >= start_on),
  CONSTRAINT reservation_no_overlap EXCLUDE USING gist (
    org_id WITH =,
    asset_id WITH =,
    daterange(start_on, end_on, '[]') WITH &&
  ) WHERE (status IN ('held', 'active'))
);

CREATE INDEX reservation_line_idx ON rental.reservation (org_id, rental_line_id);

ALTER TABLE rental.reservation ENABLE ROW LEVEL SECURITY;
ALTER TABLE rental.reservation FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON rental.reservation
  FOR ALL TO app_user
  USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
  WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE ON rental.reservation TO app_user;
