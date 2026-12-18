import QRCode from 'qrcode';

export const scripts = {
  devanagari: { label: 'Devanagari (hi)', family: 'Noto Sans Devanagari', sample: 'श्रीमती प्रज्ञा क्षत्रिय द्विवेदी, ज्ञान संस्थान' },
  bengali: { label: 'Bengali (bn)', family: 'Noto Sans Bengali', sample: 'শ্রীমতী ক্ষমা বিশ্বাস, বিজ্ঞান প্রতিষ্ঠান' },
  tamil: { label: 'Tamil (ta)', family: 'Noto Sans Tamil', sample: 'திருமதி கிருஷ்ணன் ஸ்ரீநிவாசன்' },
  telugu: { label: 'Telugu (te)', family: 'Noto Sans Telugu', sample: 'శ్రీమతి కృష్ణ ప్రసాద్, క్షేత్రం స్త్రీ' },
  kannada: { label: 'Kannada (kn)', family: 'Noto Sans Kannada', sample: 'ಶ್ರೀಮತಿ ಕೃಷ್ಣಮೂರ್ತಿ, ಕ್ಷೇತ್ರ ಸ್ತ್ರೀ' },
};

export const stress = {
  devanagari: 'क्ष त्र ज्ञ श्र द्व र्क कि कु कृ क्त्य',
  bengali: 'ক্ষ ত্র জ্ঞ শ্র ক্ত র‍্য কি কু কৃ',
  tamil: 'க்ஷ ஸ்ரீ கொ கோ கௌ கு கூ ஙி ட்டு',
  telugu: 'క్ష త్ర జ్ఞ శ్ర క్త కొ కో క్ర్య',
  kannada: 'ಕ್ಷ ತ್ರ ಜ್ಞ ಶ್ರ ಕ್ತ ಕೊ ಕೋ ರ್ಕ',
};

export const contract = {
  org: 'Acme Rentals Pvt Ltd',
  orgAddr: '4th Floor, Plot 12, HITEC City, Hyderabad 500081',
  title: 'Rental contract',
  rental: 'RNT-000457',
  termsVersion: 'Terms v3',
  customer: 'श्रीमती प्रज्ञा क्षत्रिय',
  customerAddr: 'द्विवेदी भवन, ज्ञानपुर, उत्तर प्रदेश',
  dates: '2026-12-20 to 2027-01-19',
  rateBasis: 'Per day',
  deposit: '₹ 30,000.00',
  accepted: 'Not accepted yet',
  lines: [
    { model: 'Dell Latitude 5440', serial: 'SN7F3K9Q2L', days: 30, rate: '₹ 450.00', total: '₹ 13,500.00' },
    { model: 'Lenovo ThinkPad T14', serial: 'PF4XQ81B7C', days: 30, rate: '₹ 500.00', total: '₹ 15,000.00' },
    { model: 'HP EliteBook 840', serial: '5CG2318M0D', days: 30, rate: '₹ 475.00', total: '₹ 14,250.00' },
  ],
  grandTotal: '₹ 42,750.00',
};

export const labels = [
  { tag: 'GL-000123', model: 'Dell Latitude 5440', modelLocal: 'டெல் லேட்டிட்யூட் 5440', org: 'Acme Rentals', url: 'https://gearlivo.example/q/k7Qm2xP9aD' },
  { tag: 'GL-000124', model: 'Lenovo ThinkPad T14', modelLocal: 'லெனோவா திங்க்பேட் T14', org: 'Acme Rentals', url: 'https://gearlivo.example/q/r3Tn8cV1bE' },
  { tag: 'GL-000125', model: 'HP EliteBook 840', modelLocal: 'ஹெச்பி எலைட்புக் 840', org: 'Acme Rentals', url: 'https://gearlivo.example/q/w9Ls4yH6fJ' },
];

export async function qrSvg(url) {
  const s = await QRCode.toString(url, { type: 'svg', errorCorrectionLevel: 'Q', margin: 4 });
  return s.replace(/<svg /, '<svg class="qr" ');
}

export function qrMatrix(url) {
  const q = QRCode.create(url, { errorCorrectionLevel: 'Q' });
  return { size: q.modules.size, data: q.modules.data };
}

const fontFaces = () => {
  const faces = [];
  const add = (family, file, weight) =>
    faces.push(`@font-face{font-family:'${family}';font-weight:${weight};src:url('fonts/${file}') format('woff');}`);
  for (const w of [400, 600]) {
    add('Noto Sans', `noto-sans-latin-${w}-normal.woff`, w);
    add('Noto Sans Ext', `noto-sans-latin-ext-${w}-normal.woff`, w);
    for (const s of Object.keys(scripts)) add(scripts[s].family, `noto-sans-${s}-${s}-${w}-normal.woff`, w);
  }
  return faces.join('\n');
};

const stack = `'Noto Sans','Noto Sans Ext','Noto Sans Devanagari','Noto Sans Bengali','Noto Sans Tamil','Noto Sans Telugu','Noto Sans Kannada'`;

const baseCss = `
${fontFaces()}
*{box-sizing:border-box}
html,body{margin:0;padding:0}
body{font-family:${stack};font-size:10pt;line-height:1.5;color:#111}
h1{font-size:18pt;margin:0 0 2mm;font-weight:600}
h2{font-size:11pt;margin:6mm 0 2mm;font-weight:600}
.mono{font-family:'Noto Sans',monospace;letter-spacing:.02em}
table{border-collapse:collapse;width:100%}
th,td{border-bottom:.3mm solid #bbb;padding:1.5mm 2mm;text-align:left;vertical-align:top}
td.r,th.r{text-align:right}
`;

export function contractHtml() {
  const c = contract;
  const rows = c.lines.map((l) => `<tr><td>${l.model}</td><td class="mono">${l.serial}</td><td class="r">${l.days}</td><td class="r">${l.rate}</td><td class="r">${l.total}</td></tr>`).join('');
  const sc = Object.values(scripts).map((s) => `<tr><td>${s.label}</td><td>${s.sample}</td></tr>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><base href="file:///app/"><title>${c.title}</title><style>
@page{size:A4;margin:18mm}
${baseCss}
.hdr{border-bottom:.6mm solid #3b3bd6;padding-bottom:3mm;margin-bottom:5mm}
.sig{border:.3mm solid #666;height:28mm;width:80mm;margin-top:4mm;padding:2mm;font-size:8pt;color:#555}
</style></head><body>
<div class="hdr"><h1>${c.org}</h1><div>${c.orgAddr}</div></div>
<h1>${c.title} ${c.rental}</h1>
<div>${c.termsVersion} · ${c.accepted}</div>
<h2>Customer</h2>
<div>${c.customer}</div><div>${c.customerAddr}</div>
<div>Dates: ${c.dates} · Rate basis: ${c.rateBasis} · Expected deposit: ${c.deposit}</div>
<h2>Lines</h2>
<table><thead><tr><th>Model</th><th>Serial</th><th class="r">Days</th><th class="r">Rate</th><th class="r">Total</th></tr></thead><tbody>${rows}
<tr><td colspan="4" class="r"><b>Total</b></td><td class="r"><b>${c.grandTotal}</b></td></tr></tbody></table>
<h2>Script fixtures (DST-080)</h2>
<table><tbody>${sc}</tbody></table>
<h2>Signature</h2>
<div class="sig">Signature of the customer</div>
</body></html>`;
}

export async function labelsHtml() {
  const cells = [];
  for (const l of labels) {
    cells.push(`<div class="lbl">${await qrSvg(l.url)}<div class="t"><div class="tag mono">${l.tag}</div><div>${l.model}</div><div class="ta">${l.modelLocal}</div><div class="org">${l.org}</div></div></div>`);
  }
  return `<!doctype html><html><head><meta charset="utf-8"><base href="file:///app/"><title>Labels</title><style>
@page{size:A4;margin:0}
${baseCss}
body{width:210mm;height:297mm;position:relative}
.lbl{position:absolute;width:63.5mm;height:33.9mm;display:flex;gap:2mm;align-items:center;padding:1.5mm;border:.1mm dotted #aaa;font-size:8pt;line-height:1.25;overflow:hidden}
.lbl:nth-child(1){left:7.2mm;top:13mm}.lbl:nth-child(2){left:73.2mm;top:13mm}.lbl:nth-child(3){left:139.2mm;top:13mm}
.qr{width:24mm;height:24mm;flex:none}
.tag{font-size:10pt;font-weight:600}
.org{color:#444}
</style></head><body>${cells.join('')}</body></html>`;
}

export function linesHtml() {
  const rows = Object.keys(scripts).flatMap((s) => [scripts[s].sample, stress[s]]).map((t) => `<div class="row">${t}</div>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><base href="file:///app/"><style>
@page{size:A4;margin:0}
${baseCss}
body{padding:10mm}
.row{height:25mm;font-size:18pt;line-height:25mm;white-space:nowrap}
</style></head><body>${rows}</body></html>`;
}
