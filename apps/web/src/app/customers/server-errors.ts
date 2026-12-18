import type { Failure } from '../errors.ts';

const knownPrefix = /^(cur|common|cmd)\./;

// The server names a field and a copy key (CUR-007: cur.field.employeeIdTaken). A key outside the three catalogues the customer screens load never reaches the screen.
export function serverFieldKey(failure: Failure | undefined, field: string): string | undefined {
  const entry = failure?.problem?.field_errors?.find((candidate) => candidate.field === field || candidate.field.endsWith(`.${field}`));
  if (entry === undefined) return undefined;
  return knownPrefix.test(entry.message) ? entry.message : 'cur.error.generic';
}
