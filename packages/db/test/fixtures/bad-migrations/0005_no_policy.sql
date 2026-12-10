-- phase: expand
-- requirements: STD-DB-02

CREATE TABLE platform.no_policy (org_id uuid NOT NULL);
ALTER TABLE platform.no_policy ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.no_policy FORCE ROW LEVEL SECURITY;
