import { platformTablesWithoutOrgId } from '../platform-tables.ts';

export interface LintViolation {
  rule: 'header-phase' | 'header-requirements' | 'org-id-column' | 'enable-rls' | 'force-rls' | 'policy-missing' | 'policy-form';
  message: string;
  file: string;
}

const phaseLine = /^--\s*phase:\s*(expand|migrate|contract)\s*$/;
const requirementsLine = /^--\s*requirements:\s*(.+)$/;
const requirementId = /\b(?:[A-Z]{2,6}-)+\d{2,4}\b/;
const nullifForm = /nullif\(\s*current_setting\(\s*'app\.[a-z_]+'\s*,\s*true\s*\)\s*,\s*''\s*\)/g;

function normalise(name: string): string {
  return name.replace(/"/g, '').toLowerCase();
}

function tableBody(sql: string, openIndex: number): string {
  let depth = 0;
  for (let i = openIndex; i < sql.length; i++) {
    if (sql[i] === '(') depth++;
    if (sql[i] === ')') {
      depth--;
      if (depth === 0) return sql.slice(openIndex + 1, i);
    }
  }
  return sql.slice(openIndex + 1);
}

function lintPolicy(statement: string, file: string): LintViolation[] {
  const violations: LintViolation[] = [];
  const command = /\bFOR\s+(ALL|SELECT|INSERT|UPDATE|DELETE)\b/i.exec(statement)?.[1]?.toUpperCase() ?? 'ALL';
  const hasUsing = /\bUSING\s*\(/i.test(statement);
  const hasCheck = /\bWITH\s+CHECK\s*\(/i.test(statement);
  const needsUsing = command !== 'INSERT';
  const needsCheck = command === 'ALL' || command === 'INSERT' || command === 'UPDATE';
  if (needsUsing && !hasUsing) violations.push({ rule: 'policy-form', file, message: 'policy needs an explicit USING (STD-DB-03)' });
  if (needsCheck && !hasCheck) violations.push({ rule: 'policy-form', file, message: 'policy needs an explicit WITH CHECK (STD-DB-03)' });
  const allSettings = statement.match(/current_setting\(/g)?.length ?? 0;
  const safeSettings = statement.match(nullifForm)?.length ?? 0;
  if (allSettings !== safeSettings) {
    violations.push({ rule: 'policy-form', file, message: "use nullif(current_setting('app.x', true), '')::uuid (STD-DB-02)" });
  }
  return violations;
}

export function lintMigration(sql: string, file: string): LintViolation[] {
  const violations: LintViolation[] = [];
  const lines = sql.split('\n');
  const header = lines.filter((l) => l.startsWith('--'));

  if (!phaseLine.test(lines[0]?.trim() ?? '')) {
    violations.push({ rule: 'header-phase', file, message: 'first line must be "-- phase: expand|migrate|contract" (STD-DB-31)' });
  }
  const requirements = header.map((l) => requirementsLine.exec(l.trim())?.[1]).find((v) => v !== undefined);
  if (requirements === undefined || !requirementId.test(requirements)) {
    violations.push({ rule: 'header-requirements', file, message: 'header needs "-- requirements:" with a requirement or ADR id (STD-DB-31)' });
  }

  const code = lines.filter((l) => !l.trim().startsWith('--')).join('\n');
  const statements = code.split(';').map((s) => s.trim());

  const tableRegex = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([\w."]+)\s*\(/gi;
  for (const match of code.matchAll(tableRegex)) {
    const name = normalise(match[1] ?? '');
    const body = tableBody(code, match.index + match[0].length - 1);
    if (!/(^|[\s,(])org_id\s/i.test(body) && !platformTablesWithoutOrgId.includes(name)) {
      violations.push({ rule: 'org-id-column', file, message: `${name} has no org_id column (STD-DB-02)` });
    }
    const escaped = name.replace('.', '\\.');
    if (!new RegExp(`ALTER\\s+TABLE\\s+${escaped}\\s+ENABLE\\s+ROW\\s+LEVEL\\s+SECURITY`, 'i').test(code)) {
      violations.push({ rule: 'enable-rls', file, message: `${name} lacks ENABLE ROW LEVEL SECURITY` });
    }
    if (!new RegExp(`ALTER\\s+TABLE\\s+${escaped}\\s+FORCE\\s+ROW\\s+LEVEL\\s+SECURITY`, 'i').test(code)) {
      violations.push({ rule: 'force-rls', file, message: `${name} lacks FORCE ROW LEVEL SECURITY` });
    }
    if (!new RegExp(`CREATE\\s+POLICY\\s+\\S+\\s+ON\\s+${escaped}\\b`, 'i').test(code)) {
      violations.push({ rule: 'policy-missing', file, message: `${name} has no CREATE POLICY` });
    }
  }

  for (const statement of statements) {
    if (/^CREATE\s+POLICY\b/i.test(statement)) violations.push(...lintPolicy(statement, file));
  }
  return violations;
}
