// `base` runs in the build (NTF-003). `release` is the full gate of NTF-012: it fails today and is not wired in.
import { checkTemplates, typesWithoutBaseTemplate } from '../src/check.ts';

const problems =
  process.argv[2] === 'release'
    ? checkTemplates().map((gap) => `${gap.type} ${gap.locale}: ${gap.problem}`)
    : typesWithoutBaseTemplate().map((type) => `${type} en-IN: missing`);

if (problems.length > 0) {
  process.stderr.write(`Notice template check failed:\n${problems.map((line) => `  - ${line}`).join('\n')}\n`);
  process.exitCode = 1;
}
