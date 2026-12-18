import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { can } from '@gearlivo/domain';
import { roles } from '../src/fixtures.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const yaml = readFileSync(path.resolve(here, '../../../packages/db/sync/sync-config.yaml'), 'utf8');

function roleLiterals(stream: string): string[] {
  const start = yaml.indexOf(`\n  ${stream}:\n`);
  if (start === -1) throw new Error(`stream ${stream} not found`);
  const rest = yaml.slice(start + 1);
  const next = rest.slice(1).search(/\n {2}[a-z_]+:\n/);
  const body = next === -1 ? rest : rest.slice(0, next + 1);
  return [...new Set([...body.matchAll(/auth\.parameter\('role'\) = '([a-z]+)'/g)].map((m) => m[1] ?? ''))].sort();
}

describe('role literals in the sync streams match the permission matrix', () => {
  it('WSP-014: invites_owner is open to exactly the roles that can member.manage', () => {
    const allowed = roles.filter((role) => can(role, 'member.manage')).sort();
    expect(allowed).not.toEqual([]);
    expect(roleLiterals('invites_owner')).toEqual(allowed);
  });

  it.each(['org_settings_owner', 'approval_policy_owner'])('WSP-020, WSP-023: %s is open to exactly the roles that can org.settings.manage and approvalPolicy.manage', (stream) => {
    const allowed = roles.filter((role) => can(role, 'org.settings.manage') && can(role, 'approvalPolicy.manage')).sort();
    expect(allowed).not.toEqual([]);
    expect(roleLiterals(stream)).toEqual(allowed);
  });

  it.each(['org_basics', 'me'])('SHL-042: %s is open to all four roles', (stream) => {
    expect(roleLiterals(stream)).toEqual([...roles].sort());
  });
});
