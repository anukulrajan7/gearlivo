-- phase: expand
-- requirements: GP-016, GP-OQ-07, RNT-09, STD-DB-37
-- The counter shows the terms version beside the acknowledgement (GP-016). The version is pinned at reserve and is not secret: every role that already reads the rental row reads it.
-- A publication column list cannot be altered in place, so the table leaves the publication and returns with the one extra column. No grant changes: powersync_repl already has SELECT.

ALTER PUBLICATION powersync DROP TABLE rental.rental;
ALTER PUBLICATION powersync ADD TABLE rental.rental (id, org_id, status, start_on, end_on, customer_id, rate_basis, terms_version, row_version, created_by, created_at, updated_at);
