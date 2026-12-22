import { fillTerms } from '@gearlivo/domain';
import type { TermsTemplate } from '@gearlivo/domain';
import { formatDate, formatPaise } from './format.ts';
import type { ContractData } from './types.ts';

export function escapeHtml(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

export const fontFaces = (fontsUrl: string): string => {
  const rules: string[] = [];
  const add = (family: string, file: string, weight: number) => {
    rules.push(`@font-face{font-family:'${family}';font-weight:${String(weight)};src:url('${fontsUrl}${file}') format('woff');}`);
  };
  for (const weight of [400, 600]) {
    add('Noto Sans', `noto-sans-latin-${String(weight)}-normal.woff`, weight);
    add('Noto Sans Ext', `noto-sans-latin-ext-${String(weight)}-normal.woff`, weight);
    add('Noto Sans Devanagari', `noto-sans-devanagari-devanagari-${String(weight)}-normal.woff`, weight);
  }
  return rules.join('\n');
};

/**
 * GP-035, DS-060: the contract as one HTML page set. Every value is escaped; the page carries a CSP with no script and only file: fonts, and the
 * renderer also aborts every request that is not file:, data: or about:. `fontsUrl` is a file: URL ending in "/" (no network fonts, DS-060).
 */
export function renderContractHtml(data: ContractData, terms: TermsTemplate, fontsUrl: string): string {
  const e = escapeHtml;
  const values = {
    org_name: data.orgName,
    customer_name: data.customerName,
    start_on: formatDate(data.startOn),
    end_on: formatDate(data.endOn),
    deposit: formatPaise(data.depositPaise),
    line_count: String(data.lines.length),
  };
  const money = (paise: bigint | undefined): string => (paise === undefined ? '-' : formatPaise(paise));
  const ownDates = data.lines.some((line) => line.startOn !== data.startOn || line.endOn !== data.endOn);
  const rows = data.lines
    .map(
      (line) =>
        `<tr><td class="mono nw">${e(line.businessId)}</td><td>${e(line.model)}</td><td class="mono nw">${e(line.serial)}</td><td>${e(line.recipient ?? '-')}</td>` +
        (ownDates ? `<td>${e(formatDate(line.startOn))} to ${e(formatDate(line.endOn))}</td>` : '') +
        `<td class="r nw">${e(money(line.ratePaise))}${line.rateBasis === undefined ? '' : ` / ${e(line.rateBasis)}`}</td>` +
        `<td class="r nw">${line.periods === undefined ? '-' : String(line.periods)}</td><td class="r nw">${e(money(line.subtotalPaise))}</td></tr>`,
    )
    .join('');
  const clauses = terms.clauses.map((clause) => `<h3>${e(clause.heading)}</h3><p>${e(fillTerms(clause.body, values))}</p>`).join('');
  const address = data.customerAddress === undefined ? '' : `<div>${e(data.customerAddress)}</div>`;
  const gstin = data.customerGstin === undefined ? '' : `<div>GSTIN <span class="mono">${e(data.customerGstin)}</span></div>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src file:">
<title>${e(terms.title)}</title><style>
@page{size:A4;margin:16mm}
${fontFaces(fontsUrl)}
*{box-sizing:border-box}
html,body{margin:0;padding:0}
body{font-family:'Noto Sans','Noto Sans Ext','Noto Sans Devanagari',sans-serif;font-size:9.5pt;line-height:1.5;color:#111}
h1{font-size:17pt;margin:0 0 1mm;font-weight:600}
h2{font-size:11pt;margin:6mm 0 2mm;font-weight:600}
h3{font-size:9.5pt;margin:3mm 0 0;font-weight:600}
p{margin:0}
.hdr{border-bottom:.6mm solid #3b3bd6;padding-bottom:3mm;margin-bottom:4mm}
.mono{font-variant-numeric:tabular-nums;letter-spacing:.02em}
table{border-collapse:collapse;width:100%}
th,td{border-bottom:.3mm solid #bbb;padding:1.2mm 1.5mm;text-align:left;vertical-align:top;font-size:8.5pt}
td.r,th.r{text-align:right}
td.nw{white-space:nowrap}
tr,.keep{break-inside:avoid}
.totals{margin-top:3mm;text-align:right}
.sig{border:.3mm solid #666;height:24mm;width:80mm;margin-top:3mm;padding:2mm;font-size:8pt;color:#555}
</style></head><body>
<div class="hdr"><h1>${e(data.orgName)}</h1><div>Rental contract</div></div>
<div><b>Terms version</b> ${e(terms.version)}</div>
<div><b>Acceptance</b> Not accepted yet</div>
<h2>Customer</h2>
<div>${e(data.customerName)}</div>${gstin}${address}
<div><b>Dates</b> ${e(formatDate(data.startOn))} to ${e(formatDate(data.endOn))} · <b>Rate basis</b> ${e(data.rateBasis)} · <b>Expected deposit</b> ${e(formatPaise(data.depositPaise))}</div>
<h2>Devices</h2>
<table><thead><tr><th>Asset ID</th><th>Model</th><th>Serial</th><th>Recipient</th>${ownDates ? '<th>Dates</th>' : ''}<th class="r">Rate</th><th class="r">Periods</th><th class="r">Amount</th></tr></thead><tbody>${rows}</tbody></table>
<div class="totals"><b>Total rent</b> ${e(formatPaise(data.totalPaise))} · <b>Expected deposit</b> ${e(formatPaise(data.depositPaise))}</div>
<h2>${e(terms.title)}</h2>${clauses}
<div class="keep"><h2>Signature</h2><div class="sig">Signature of the customer</div></div>
</body></html>`;
}
