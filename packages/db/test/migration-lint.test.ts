import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { lintMigration } from '../src/lint/migration-lint.ts';

const here = path.dirname(fileURLToPath(import.meta.url));

function lintFixture(dir: string, file: string) {
  return lintMigration(readFileSync(path.join(here, 'fixtures', dir, file), 'utf8'), file);
}

describe('migration lint', () => {
  it('STD-DB-02: a correct tenant table passes', () => {
    expect(lintFixture('good-migrations', '0100_good_table.sql')).toEqual([]);
  });

  it('STD-DB-31: a missing phase header is caught', () => {
    expect(lintFixture('bad-migrations', '0001_no_header.sql').map((v) => v.rule)).toContain('header-phase');
  });

  it('STD-DB-31: a header without a requirement or ADR id is caught', () => {
    expect(lintFixture('bad-migrations', '0002_no_requirement_ids.sql').map((v) => v.rule)).toContain('header-requirements');
  });

  it('STD-DB-02: a table without org_id is caught', () => {
    expect(lintFixture('bad-migrations', '0003_no_org_id.sql').map((v) => v.rule)).toContain('org-id-column');
  });

  it('STD-DB-02: a table without FORCE ROW LEVEL SECURITY is caught', () => {
    expect(lintFixture('bad-migrations', '0004_no_force.sql').map((v) => v.rule)).toContain('force-rls');
  });

  it('STD-DB-02: a table without a policy is caught', () => {
    expect(lintFixture('bad-migrations', '0005_no_policy.sql').map((v) => v.rule)).toContain('policy-missing');
  });

  it('STD-DB-02: the bare current_setting form is caught', () => {
    expect(lintFixture('bad-migrations', '0006_bare_current_setting.sql').map((v) => v.rule)).toContain('policy-form');
  });

  it('STD-DB-03: a policy without WITH CHECK is caught', () => {
    expect(lintFixture('bad-migrations', '0007_missing_with_check.sql').map((v) => v.rule)).toContain('policy-form');
  });

  it('STD-DB-02: a FORCE ROW LEVEL SECURITY hidden in a block comment is caught', () => {
    expect(lintFixture('bad-migrations', '0008_block_comment_force.sql').map((v) => v.rule)).toContain('force-rls');
  });

  it('STD-DB-02: USING (true) WITH CHECK (true) is caught', () => {
    const rules = lintFixture('bad-migrations', '0009_true_using_and_check.sql').map((v) => v.rule);
    expect(rules).toContain('policy-form');
    expect(rules).toContain('policy-missing');
  });

  it('STD-DB-02: a tenant USING with WITH CHECK (true) is caught', () => {
    expect(lintFixture('bad-migrations', '0010_true_check.sql').map((v) => v.rule)).toContain('policy-form');
  });

  it('STD-DB-02: a closed-list platform table may have no org_id but still needs FORCE RLS and a policy (ADR-0019)', () => {
    const sql = `-- phase: expand
-- requirements: ADR-0019
CREATE TABLE platform.operator (id uuid PRIMARY KEY);
ALTER TABLE platform.operator ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.operator FORCE ROW LEVEL SECURITY;
CREATE POLICY own_row ON platform.operator FOR SELECT TO platform_ops USING (id = nullif(current_setting('app.operator_id', true), '')::uuid);`;
    expect(lintMigration(sql, 'x.sql')).toEqual([]);
    const withoutForce = sql.replace('ALTER TABLE platform.operator FORCE ROW LEVEL SECURITY;\n', '');
    expect(lintMigration(withoutForce, 'x.sql').map((v) => v.rule)).toContain('force-rls');
  });

  it('STD-DB-02: a table that is not on the platform list needs org_id even if it looks similar', () => {
    const sql = `-- phase: expand
-- requirements: ADR-0019
CREATE TABLE platform.operator_two (id uuid PRIMARY KEY);`;
    expect(lintMigration(sql, 'x.sql').map((v) => v.rule)).toContain('org-id-column');
  });

  it('STD-DB-10: the real migrations pass the lint', () => {
    const dir = path.resolve(here, '../migrations');
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql'))) {
      expect(lintMigration(readFileSync(path.join(dir, file), 'utf8'), file), file).toEqual([]);
    }
  });
});
