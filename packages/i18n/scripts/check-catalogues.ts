import { readFileSync } from 'node:fs';
import { checkCatalogues } from '../src/catalogue-check.ts';
import { readAllCatalogues } from '../src/catalogue-files.ts';

// Usage: check-catalogues [--used <file>]. The file lists one used key per line (the output of the
// key extractor). Without it only key shape, ICU parsing and en-IN parity are checked.
const flag = process.argv.indexOf('--used');
const usedFile = flag === -1 ? undefined : process.argv[flag + 1];
const usedKeys = usedFile === undefined ? undefined : readFileSync(usedFile, 'utf8').split('\n').map((line) => line.trim()).filter((line) => line !== '');

const result = checkCatalogues({ catalogues: readAllCatalogues(), ...(usedKeys === undefined ? {} : { usedKeys }) });
for (const problem of result.problems) {
  process.stderr.write(`${problem.locale}: ${problem.kind}: ${problem.key}${problem.detail === undefined ? '' : ` (${problem.detail})`}\n`);
}
if (!result.ok) process.exit(1);
process.stdout.write('catalogues ok\n');
