import { join } from 'node:path';
import { build, writeFiles } from '../src/pipeline/build.ts';
import { TokenBuildError } from '../src/pipeline/model.ts';
import { parseArgs } from './args.ts';

const root = join(import.meta.dirname, '..');
const args = parseArgs(process.argv.slice(2), {
  src: join(root, 'src'),
  pairs: join(root, 'contrast.pairs.json'),
  out: join(root, 'dist'),
});

try {
  const result = await build({ srcDir: args.src, pairsFile: args.pairs });
  writeFiles(args.out, result.files);
  if (result.contrast.problems.length > 0) {
    process.stderr.write(`Contrast check failed:\n${result.contrast.problems.map((p) => `  - ${p}`).join('\n')}\n`);
    process.exitCode = 1;
  } else {
    process.stdout.write(`Built ${String(Object.keys(result.files).length)} files into ${args.out}\n`);
  }
} catch (error) {
  process.stderr.write(`${error instanceof TokenBuildError ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
