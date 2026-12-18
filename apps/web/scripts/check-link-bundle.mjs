import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// SHL-035: the recipient entry (link.html) may ship at most 150 KB of JavaScript, gzipped, counting every chunk it loads before it renders.
// Only static imports are followed. A dynamic import() is fetched later (for example the locale catalogues) and is not counted; the scan looks for `import"./x.js"` and `from"./x.js"` only.
const limitBytes = 150 * 1024;
const dist = path.resolve(import.meta.dirname, '../dist');
const html = fs.readFileSync(path.join(dist, 'link.html'), 'utf8');
const queue = [...html.matchAll(/(?:src|href)="\/(assets\/[^"]+\.js)"/g)].map((match) => match[1]);
const seen = new Set();
let total = 0;
while (queue.length > 0) {
  const file = queue.pop();
  if (file === undefined || seen.has(file)) continue;
  seen.add(file);
  const source = fs.readFileSync(path.join(dist, file));
  total += zlib.gzipSync(source).length;
  for (const match of source.toString().matchAll(/(?:^|[;}])import(?:[^'"]*?from)?\s*["']\.\/([^"']+)["']/g)) queue.push(`assets/${match[1]}`);
}
const kb = (total / 1024).toFixed(1);
if (total > limitBytes) {
  process.stderr.write(`SHL-035: the link entry is ${kb} KB gzipped JavaScript, over the 150 KB limit.\n`);
  process.exit(1);
}
process.stdout.write(`SHL-035: the link entry is ${kb} KB gzipped JavaScript (limit 150 KB).\n`);
