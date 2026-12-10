import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lintMigration } from '../lint/migration-lint.ts';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../migrations');
const violations = readdirSync(dir)
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .flatMap((file) => lintMigration(readFileSync(path.join(dir, file), 'utf8'), file));

for (const v of violations) process.stderr.write(`${v.file}: [${v.rule}] ${v.message}\n`);
if (violations.length > 0) process.exit(1);
process.stdout.write('Migration lint passed.\n');
