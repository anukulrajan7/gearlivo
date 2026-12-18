import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { contractHtml, labelsHtml, linesHtml } from './fixtures.mjs';
import { peakMemoryMiB } from './mem.mjs';

const t0 = performance.now();
const outDir = 'out/a';
mkdirSync(outDir, { recursive: true });
const sandbox = process.env.SANDBOX === '1';
const docs = { contract: contractHtml(), labels: await labelsHtml() };
const blocked = [];

const browser = await chromium.launch({ chromiumSandbox: sandbox, args: ['--disable-gpu', '--font-render-hinting=none'] });
const ctx = await browser.newContext({ offline: true, deviceScaleFactor: 2, viewport: { width: 794, height: 1123 } });
await ctx.route('**/*', (route) => {
  const u = route.request().url();
  if (u.startsWith('file:') || u.startsWith('data:') || u.startsWith('about:')) return route.continue();
  blocked.push(u);
  return route.abort();
});

const render = async (name, html, shot) => {
  const page = await ctx.newPage();
  writeFileSync(`${outDir}/${name}.src.html`, html);
  await page.goto(`file:///app/${outDir}/${name}.src.html`, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  if (shot) await page.screenshot({ path: `${outDir}/${name}.screenshot.png`, fullPage: true });
  await page.close();
  return pdf;
};

const timings = {};
const sizes = {};
for (const [name, html] of Object.entries(docs)) {
  const s = performance.now();
  const pdf = await render(name, html, true);
  timings[`${name}_first_ms`] = Math.round(performance.now() - s);
  writeFileSync(`${outDir}/${name}.pdf`, pdf);
  sizes[name] = pdf.length;
}
const coldMs = Math.round(performance.now() - t0);
writeFileSync(`${outDir}/lines.pdf`, await render('lines', linesHtml(), false));
const warm = [];
for (let i = 0; i < (process.env.ONCE ? 1 : 10); i++) {
  const s = performance.now();
  await render('contract', docs.contract, false);
  warm.push(performance.now() - s);
}
warm.sort((a, b) => a - b);
await browser.close();
writeFileSync(`${outDir}/metrics.json`, JSON.stringify({
  candidate: 'A chromium', sandbox, coldMs_launch_plus_two_docs: coldMs, ...timings, warmContractMedianMs: Math.round(warm[5]),
  sizes, blockedRequests: blocked, peakMemMiB: peakMemoryMiB(),
}, null, 1));
