-- phase: expand
-- requirements: STD-DB-02

CREATE TABLE platform.no_org (id uuid PRIMARY KEY);
ALTER TABLE platform.no_org ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.no_org FORCE ROW LEVEL SECURITY;
CREATE POLICY p ON platform.no_org USING (true) WITH CHECK (true);
