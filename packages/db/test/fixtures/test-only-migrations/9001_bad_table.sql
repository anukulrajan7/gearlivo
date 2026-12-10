-- phase: expand
-- requirements: STD-TEST-11
-- Test-only: a table with no RLS at all. Never copied into packages/db/migrations.

CREATE TABLE platform.planted_bad_table (id int);
