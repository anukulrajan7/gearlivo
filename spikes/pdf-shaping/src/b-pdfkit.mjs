import { createWriteStream, mkdirSync, statSync } from 'node:fs';
import PDFDocument from 'pdfkit';
import { contract, labels, scripts, stress, qrMatrix } from './fixtures.mjs';
import { peakMemoryMiB } from './mem.mjs';
import { writeFileSync } from 'node:fs';

const MODE = process.env.MODE === 'c' ? 'c' : 'b';
const outDir = MODE === 'c' ? 'out/c-latin' : 'out/b-pdfkit';
mkdirSync(outDir, { recursive: true });
const FIXED = new Date('2026-12-18T00:00:00Z');
const mm = (v) => (v * 72) / 25.4;

const scriptOf = (ch) => {
  const c = ch.codePointAt(0);
  if (c >= 0x900 && c <= 0x97f) return 'devanagari';
  if (c >= 0x980 && c <= 0x9ff) return 'bengali';
  if (c >= 0xb80 && c <= 0xbff) return 'tamil';
  if (c >= 0xc00 && c <= 0xc7f) return 'telugu';
  if (c >= 0xc80 && c <= 0xcff) return 'kannada';
  if (c === 0x20b9) return 'devanagari';
  return 'latin';
};

function registerFonts(doc) {
  for (const w of [400, 600]) {
    doc.registerFont(`latin-${w}`, `fonts/noto-sans-latin-${w}-normal.woff`);
    for (const s of Object.keys(scripts)) doc.registerFont(`${s}-${w}`, `fonts/noto-sans-${s}-${s}-${w}-normal.woff`);
  }
}

function runs(text) {
  const out = [];
  for (const ch of text) {
    const s = scriptOf(ch);
    const last = out[out.length - 1];
    if (last && (last.s === s || /[\s‌‍,.·:()\-]/.test(ch) && s === 'latin' && last.s !== 'latin' && false)) last.t += ch;
    else out.push({ s, t: ch });
  }
  return out;
}

function text(doc, str, x, y, { size = 10, weight = 400, width, align = 'left' } = {}) {
  doc.fontSize(size);
  if (MODE === 'c') {
    const ascii = [...str].map((ch) => (scriptOf(ch) === 'latin' || ch === '₹' ? ch : '')).join('').replace(/\s+/g, ' ');
    doc.font(`latin-${weight}`);
    const a = ascii.replace('₹', 'Rs');
    doc.text(a, x, y, { width, align, lineBreak: false });
    return;
  }
  const rs = runs(str);
  let cx = x;
  const totalW = width && align === 'right' ? rs.reduce((a, r) => a + doc.font(`${r.s}-${weight}`).widthOfString(r.t), 0) : 0;
  if (align === 'right') cx = x + width - totalW;
  for (const r of rs) {
    doc.font(`${r.s}-${weight}`);
    doc.text(r.t, cx, y, { lineBreak: false });
    cx += doc.widthOfString(r.t);
  }
}

function qr(doc, url, x, y, sizeMm) {
  const { size, data } = qrMatrix(url);
  const quiet = 4;
  const m = mm(sizeMm) / (size + quiet * 2);
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (data[r * size + c]) doc.rect(x + (c + quiet) * m, y + (r + quiet) * m, m, m).fill('#000');
}

function newDoc(file, fixedDate) {
  const doc = new PDFDocument({ size: 'A4', margin: 0, info: fixedDate ? { CreationDate: FIXED, ModDate: FIXED } : {} });
  doc._out = createWriteStream(file);
  doc.pipe(doc._out);
  registerFonts(doc);
  return doc;
}

const end = (doc) => new Promise((res) => { doc._out.on('finish', res); doc.end(); });

async function contractPdf(file, fixedDate = true) {
  const doc = newDoc(file, fixedDate);
  const c = contract;
  const L = mm(18);
  let y = mm(18);
  doc.fillColor('#111');
  text(doc, c.org, L, y, { size: 18, weight: 600 }); y += 26;
  text(doc, c.orgAddr, L, y); y += 14;
  doc.moveTo(L, y).lineTo(mm(192), y).lineWidth(1.5).strokeColor('#3b3bd6').stroke(); y += 14;
  text(doc, `${c.title} ${c.rental}`, L, y, { size: 18, weight: 600 }); y += 26;
  text(doc, `${c.termsVersion} · ${c.accepted}`, L, y); y += 22;
  text(doc, 'Customer', L, y, { size: 11, weight: 600 }); y += 16;
  text(doc, c.customer, L, y); y += 15;
  text(doc, c.customerAddr, L, y); y += 15;
  text(doc, `Dates: ${c.dates} · Rate basis: ${c.rateBasis} · Expected deposit: ${c.deposit}`, L, y); y += 22;
  text(doc, 'Lines', L, y, { size: 11, weight: 600 }); y += 16;
  const cols = [L, L + 190, L + 300, L + 350, L + 420];
  const row = (cells, weight = 400) => {
    cells.forEach((v, i) => text(doc, String(v), cols[i], y, { weight, width: i >= 2 ? (i === 4 ? 75 : 45) : undefined, align: i >= 2 ? 'right' : 'left' }));
    y += 17;
    doc.moveTo(L, y - 2).lineTo(mm(192), y - 2).lineWidth(0.4).strokeColor('#bbb').stroke();
  };
  row(['Model', 'Serial', 'Days', 'Rate', 'Total'], 600);
  for (const l of c.lines) row([l.model, l.serial, l.days, l.rate, l.total]);
  row(['', '', '', 'Total', c.grandTotal], 600);
  y += 8;
  text(doc, 'Script fixtures (DST-080)', L, y, { size: 11, weight: 600 }); y += 18;
  for (const s of Object.values(scripts)) { text(doc, s.label, L, y); text(doc, s.sample, L + 120, y); y += 20; }
  y += 6;
  text(doc, 'Signature', L, y, { size: 11, weight: 600 }); y += 16;
  doc.rect(L, y, mm(80), mm(28)).lineWidth(0.8).strokeColor('#666').stroke();
  text(doc, 'Signature of the customer', L + 6, y + 6, { size: 8 });
  await end(doc);
}

async function labelsPdf(file, fixedDate = true) {
  const doc = newDoc(file, fixedDate);
  labels.forEach((l, i) => {
    const x = mm(7.2 + i * 66);
    const y = mm(13);
    doc.rect(x, y, mm(63.5), mm(33.9)).dash(1, { space: 2 }).lineWidth(0.3).strokeColor('#aaa').stroke().undash();
    doc.fillColor('#000');
    qr(doc, l.url, x + mm(1.5), y + mm(4.95), 24);
    const tx = x + mm(28);
    text(doc, l.tag, tx, y + mm(6), { size: 10, weight: 600 });
    text(doc, l.model, tx, y + mm(11.5), { size: 8 });
    text(doc, l.modelLocal, tx, y + mm(16), { size: 8 });
    text(doc, l.org, tx, y + mm(21), { size: 8 });
  });
  await end(doc);
}

async function linesPdf(file) {
  const doc = newDoc(file, true);
  doc.fillColor('#000');
  let i = 0;
  for (const s of Object.keys(scripts)) {
    for (const str of [scripts[s].sample, stress[s]]) {
      text(doc, str, mm(10), mm(10 + 25 * i + 7), { size: 18 });
      i++;
    }
  }
  await end(doc);
}

const t0 = performance.now();
await contractPdf(`${outDir}/contract.pdf`);
await labelsPdf(`${outDir}/labels.pdf`);
const cold = Math.round(performance.now() - t0);
const warm = [];
for (let i = 0; i < (process.env.ONCE ? 1 : 10); i++) { const s = performance.now(); await contractPdf('/tmp/w.pdf'); warm.push(performance.now() - s); }
warm.sort((a, b) => a - b);
await contractPdf(`${outDir}/contract.nofixed.pdf`, false);
await linesPdf(`${outDir}/lines.pdf`);
writeFileSync(`${outDir}/metrics.json`, JSON.stringify({
  candidate: MODE === 'c' ? 'C pdfkit latin-only' : 'B2 pdfkit+fontkit', coldMs_two_docs: cold, warmContractMedianMs: Math.round(warm[5]),
  sizes: { contract: statSync(`${outDir}/contract.pdf`).size, labels: statSync(`${outDir}/labels.pdf`).size }, peakMemMiB: peakMemoryMiB(),
}, null, 1));
