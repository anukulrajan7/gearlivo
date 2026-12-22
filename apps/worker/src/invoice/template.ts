import type { InvoiceLineSnapshot, InvoiceSnapshot } from '@gearlivo/contracts';
import { formatDate, formatPaise } from '../contract/format.ts';
import { escapeHtml, fontFaces } from '../contract/template.ts';

// Spec rental-finance Appendix D. Both versions are stored with the file (RF-047): raise the matching one whenever the layout or a legal sentence changes.
export const invoiceTemplateVersion = 'invoice-2026-12';
export const invoiceLegalTextVersion = 'draft-en-2026-12';

// English only until a human translation is approved (RF-OQ-08). The wording is rf.legal.draftNotice and rf.invoice.noTax of the spec.
export const draftNotice = 'Draft, not a tax invoice';
export const noTaxNotice = 'Amounts are shown without tax. Statutory invoicing stays in your accounting tool.';

const kindLabels: Readonly<Record<InvoiceLineSnapshot['kind'], string>> = {
  rent: 'Rent',
  extension: 'Extension',
  late_fee: 'Late fee',
  damage: 'Damage',
  missing_accessory: 'Missing accessory',
  service: 'Service',
  tax: 'Tax',
};

export interface InvoiceData extends InvoiceSnapshot {
  number: string;
  issuedOn: string;
  rentalId: string | undefined;
  totalPaise: bigint;
  lines: (InvoiceLineSnapshot & { amountPaise: bigint })[];
}

export function returnStatusText(line: Pick<InvoiceLineSnapshot, 'return_status' | 'returned_on'>): string {
  if (line.return_status === null) return '-';
  if (line.return_status === 'not_returned') return 'Not returned yet';
  return line.returned_on === null ? 'Returned' : `Returned ${formatDate(line.returned_on)}`;
}

/** The notice sits in the page margin boxes and the watermark is position:fixed, so Chromium repeats all three marks on every page. */
export function renderInvoiceHtml(data: InvoiceData, fontsUrl: string): string {
  const e = escapeHtml;
  const rows = data.lines
    .map(
      (line) =>
        `<tr><td>${line.asset === null ? '' : `${e(line.asset.model)} <span class="nw">${e(line.asset.business_id)}</span> · `}${e(kindLabels[line.kind])}</td><td class="nw">${e(line.asset?.serial ?? '-')}</td>` +
        `<td>${e(returnStatusText(line))}</td><td class="r nw">${e(formatPaise(line.amountPaise))}</td></tr>`,
    )
    .join('');
  const { customer } = data;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src file:">
<title>${e(data.number)}</title><style>
${fontFaces(fontsUrl)}
@page{size:A4;margin:22mm 16mm 24mm;
@top-center{content:"${draftNotice}";font:600 9pt 'Noto Sans';color:#8a1c1c}
@bottom-left{content:"${draftNotice}. ${noTaxNotice}\\A ${invoiceTemplateVersion} · ${invoiceLegalTextVersion}";white-space:pre-line;font:7pt 'Noto Sans';color:#444;width:80%}
@bottom-right{content:"Page " counter(page) " of " counter(pages);font:7pt 'Noto Sans';color:#444}}
*{box-sizing:border-box}
html,body{margin:0;padding:0}
body{font-family:'Noto Sans','Noto Sans Ext','Noto Sans Devanagari',sans-serif;font-size:9.5pt;line-height:1.5;color:#111}
h1{font-size:17pt;margin:0;font-weight:600}
h2{font-size:11pt;margin:6mm 0 1mm;font-weight:600}
.hdr{border-bottom:.6mm solid #3b3bd6;padding-bottom:3mm;margin-bottom:4mm}
.wm{position:fixed;top:45%;left:0;right:0;text-align:center;transform:rotate(-32deg);font-size:34pt;font-weight:600;color:rgba(138,28,28,.10)}
table{border-collapse:collapse;width:100%;margin-top:6mm}
th,td{border-bottom:.3mm solid #bbb;padding:1.4mm 1.5mm;text-align:left;vertical-align:top;font-size:8.5pt;overflow-wrap:anywhere}
.r{text-align:right}
.nw{white-space:nowrap}
tr,.total{break-inside:avoid}
.total{margin-top:4mm;text-align:right;font-size:11pt;font-weight:600}
</style></head><body>
<div class="wm">${draftNotice}</div>
<div class="hdr"><h1>${e(data.organization_name)}</h1><div>${e(data.number)} · ${e(formatDate(data.issuedOn))}</div></div>
<h2>Customer</h2><div>${e(customer.name)}</div>${customer.billing_address === null ? '' : `<div>${e(customer.billing_address)}</div>`}${customer.gstin === null ? '' : `<div>GSTIN ${e(customer.gstin)}</div>`}
${data.rentalId === undefined ? '' : `<div>Rental ${e(data.rentalId)}</div>`}
<table><thead><tr><th>Description</th><th>Serial number</th><th>Status</th><th class="r">Amount</th></tr></thead><tbody>${rows}</tbody></table>
<div class="total">Total (no tax) ${e(formatPaise(data.totalPaise))}</div>
</body></html>`;
}
