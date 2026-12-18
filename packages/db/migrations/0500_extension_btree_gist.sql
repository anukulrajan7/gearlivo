-- phase: expand
-- requirements: ADR-0001, RF-003, GP-005
-- btree_gist lets one exclusion constraint mix equality (org_id, unit or model id) with range overlap (&&).
-- It is a trusted extension (PostgreSQL 13+), so the non-superuser migrator role can install it with CREATE on the database.
-- Reservation overlap (0510) and price-policy window overlap (0530) both depend on it.

CREATE EXTENSION IF NOT EXISTS btree_gist;
