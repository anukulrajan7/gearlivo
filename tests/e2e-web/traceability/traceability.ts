import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import deferredFile from './deferred.json' with { type: 'json' };
import inIdsFile from './in-ids.json' with { type: 'json' };

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

const specs = ['app-shell', 'design-system', 'commands-and-sync', 'workspace-and-team', 'asset-catalog', 'customers', 'secure-links', 'smart-actions', 'rental-golden-path', 'evidence-video-ai', 'rental-finance'] as const;

export type Proof = { kind: 'test'; files: string[] } | { kind: 'design-review'; rows: string[] } | { kind: 'deferred'; reason: string } | { kind: 'missing' };

export interface Row {
  readonly id: string;
  readonly proof: Proof;
}

const idPattern = /\b([A-Z]{2,3})-(\d{3})\b/g;

// "CTT-046/047", "WST-039, 067", "CAT-003 / CAT-004" and "CMD-010..012" each name several IDs.
export function extractIds(text: string): string[] {
  const found = new Set<string>();
  const tail = /^(?:\s*(?:\.\.|[/,–-]|and)\s*)(?:([A-Z]{2,3})-)?(\d{3})\b/;
  for (const match of text.matchAll(idPattern)) {
    const prefix = match[1] ?? '';
    let last = Number(match[2]);
    found.add(`${prefix}-${match[2] ?? ''}`);
    let rest = text.slice(match.index + match[0].length);
    const range = /^\s*\.\.\s*(\d{3})\b/.exec(rest);
    if (range?.[1] !== undefined) {
      for (let n = last + 1; n <= Number(range[1]); n++) found.add(`${prefix}-${String(n).padStart(3, '0')}`);
      continue;
    }
    for (let next = tail.exec(rest); next !== null; next = tail.exec(rest)) {
      const nextPrefix = next[1] ?? prefix;
      last = Number(next[2]);
      found.add(`${nextPrefix}-${next[2] ?? ''}`);
      rest = rest.slice(next[0].length);
    }
  }
  return [...found];
}

const testPrefixToRequirement: Readonly<Record<string, string>> = { SHT: 'SHL', DST: 'DS', CMT: 'CMD', WST: 'WSP', CTT: 'CAT', CUT: 'CUR', LNT: 'LNK', SAT: 'SA', GPT: 'GP', EVT: 'EVD', AIT: 'AIC', RFT: 'RF' };

// A spec's test row ("| SHT-016 | e2e-web | Given ... | SHL-015 |") lists the requirement IDs the test covers (last column).
export function coveredByTestId(): Map<string, string[]> {
  const covers = new Map<string, string[]>();
  for (const spec of specs) {
    const lines = readFileSync(path.join(repoRoot, 'docs/specs', spec, 'spec.md'), 'utf8').split('\n');
    for (const line of lines) {
      if (!/^\| (SHT|DST|CMT|WST|CTT|CUT|LNT|SAT|GPT|EVT|AIT|RFT)-\d{3} \|/.test(line)) continue;
      const cells = line.trim().replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim());
      const id = cells[0];
      const last = cells.at(-1);
      if (id !== undefined && last !== undefined) covers.set(id, extractIds(last));
    }
  }
  return covers;
}

const skipCall = /\b(?:it|test|describe)\.skip\(/;

const testCall = /\b(?:it|test|describe)(?:\.[a-zA-Z]+)*\(\s*(['"`])(.*?)\1/;

// Web proof only: server, mobile, native UI and workbench tests do not prove a web requirement.
const testGlobs = ['apps/web', 'packages', 'tests/e2e-web', 'tests/client-sync'];
const excludedPrefixes = ['packages/ui-native/'];

function testFiles(): string[] {
  const listed = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', ...testGlobs], { cwd: repoRoot, encoding: 'utf8' }).split('\n');
  return listed.filter((file) => /\.(test|spec|e2e)\.tsx?$/.test(file) && !file.startsWith('tests/e2e-web/test/traceability') && !excludedPrefixes.some((prefix) => file.startsWith(prefix)));
}

export function titleIdsByFile(): Map<string, Set<string>> {
  const byFile = new Map<string, Set<string>>();
  for (const file of testFiles()) {
    const ids = new Set<string>();
    let skipIndent: number | undefined;
    for (const line of readFileSync(path.join(repoRoot, file), 'utf8').split('\n')) {
      const indent = line.length - line.trimStart().length;
      if (skipIndent !== undefined) {
        if (line.trim() === '' || indent > skipIndent) continue;
        skipIndent = undefined;
        if (/^\s*\}\);?\s*$/.test(line)) continue;
      }
      if (skipCall.test(line)) {
        skipIndent = indent;
        continue;
      }
      const title = testCall.exec(line)?.[2];
      if (title !== undefined) for (const id of extractIds(title)) ids.add(id);
    }
    if (ids.size > 0) byFile.set(file, ids);
  }
  return byFile;
}

// The checklist rows in apps/web/DESIGN-REVIEW.md. A row marked "(deferred)" records a deferral, not a check.
export function designReviewIds(): Map<string, string> {
  const rows = new Map<string, string>();
  for (const line of readFileSync(path.join(repoRoot, 'apps/web/DESIGN-REVIEW.md'), 'utf8').split('\n')) {
    const first = /^\| ([^|]+) \|/.exec(line)?.[1];
    if (first === undefined || first.includes('(deferred)')) continue;
    for (const id of extractIds(first)) rows.set(id, first.trim());
  }
  return rows;
}

export function requirementIds(): string[] {
  return Object.values(inIdsFile.specs).flat();
}

export function deferredReasons(): Map<string, string> {
  return new Map(Object.entries(deferredFile.ids));
}

function reachable(ids: Set<string>, covers: Map<string, string[]>): Set<string> {
  const all = new Set(ids);
  for (const id of ids) {
    for (const covered of covers.get(id) ?? []) all.add(covered);
    const prefix = id.split('-')[0] ?? '';
    const requirement = testPrefixToRequirement[prefix];
    if (requirement !== undefined && !covers.has(id)) all.add(`${requirement}-${id.slice(prefix.length + 1)}`);
  }
  return all;
}

export function buildTable(): Row[] {
  const covers = coveredByTestId();
  const byFile = titleIdsByFile();
  const reachableByFile = new Map([...byFile].map(([file, ids]) => [file, reachable(ids, covers)]));
  const review = designReviewIds();
  const reviewReachable = reachable(new Set(review.keys()), covers);
  const deferred = deferredReasons();
  return requirementIds().map((id) => {
    const files = [...reachableByFile].filter(([, ids]) => ids.has(id)).map(([file]) => file);
    if (files.length > 0) return { id, proof: { kind: 'test', files } };
    if (reviewReachable.has(id)) {
      const rows = [...review].filter(([reviewId]) => reachable(new Set([reviewId]), covers).has(id)).map(([, row]) => row);
      return { id, proof: { kind: 'design-review', rows } };
    }
    const reason = deferred.get(id);
    if (reason !== undefined) return { id, proof: { kind: 'deferred', reason } };
    return { id, proof: { kind: 'missing' } };
  });
}

export function problems(table: readonly Row[]): string[] {
  const out: string[] = [];
  for (const row of table) if (row.proof.kind === 'missing') out.push(`${row.id} has no test, no design-review row and no deferral`);
  const known = new Set(requirementIds());
  for (const id of deferredReasons().keys()) if (!known.has(id)) out.push(`${id} is in deferred.json but is not an In ID of the plan`);
  const covers = coveredByTestId();
  const byFile = titleIdsByFile();
  const proven = new Set<string>();
  for (const ids of byFile.values()) for (const id of reachable(ids, covers)) proven.add(id);
  for (const id of designReviewIds().keys()) for (const covered of reachable(new Set([id]), covers)) proven.add(covered);
  for (const id of deferredReasons().keys()) if (proven.has(id)) out.push(`${id} is in deferred.json but a test or design-review row now covers it`);
  return out;
}

export function summarize(table: readonly Row[]): Record<Proof['kind'], number> {
  const counts = { test: 0, 'design-review': 0, deferred: 0, missing: 0 };
  for (const row of table) counts[row.proof.kind] += 1;
  return counts;
}

export function render(table: readonly Row[]): string {
  const lines = table.map(({ id, proof }) => {
    if (proof.kind === 'test') return `${id}\t${proof.files.join(', ')}`;
    if (proof.kind === 'design-review') return `${id}\tdesign review: ${proof.rows.join(' / ')}`;
    if (proof.kind === 'deferred') return `${id}\tDEFERRED: ${proof.reason}`;
    return `${id}\tMISSING`;
  });
  return lines.join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const table = buildTable();
  process.stdout.write(`${render(table)}\n\n${JSON.stringify(summarize(table))}\n`);
}
