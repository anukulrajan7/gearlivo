import { join } from 'node:path';
import { loadResolved, readPairs } from '../src/pipeline/build.ts';
import { checkContrast } from '../src/pipeline/contrast.ts';
import { TokenBuildError } from '../src/pipeline/model.ts';
import { parseArgs } from './args.ts';

const root = join(import.meta.dirname, '..');
const args = parseArgs(process.argv.slice(2), { src: join(root, 'src'), pairs: join(root, 'contrast.pairs.json') });

try {
  const resolved = await loadResolved(args.src);
  const report = checkContrast(readPairs(args.pairs), resolved);
  if (report.problems.length > 0) {
    process.stderr.write(`Contrast check failed:\n${report.problems.map((p) => `  - ${p}`).join('\n')}\n`);
    process.exitCode = 1;
  } else {
    process.stdout.write(`Contrast check passed: ${String(report.results.length)} pair results (light and dark).\n`);
  }
} catch (error) {
  process.stderr.write(`${error instanceof TokenBuildError ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
