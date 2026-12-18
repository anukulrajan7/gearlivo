import { TERMS_V1 } from '@gearlivo/domain';
import { describe, expect, it } from 'vitest';
import { formatDate, formatPaise } from '../src/contract/format.ts';
import { escapeHtml, renderContractHtml } from '../src/contract/template.ts';
import type { ContractData } from '../src/contract/types.ts';

const data: ContractData = {
  orgName: 'Acme <b>Rentals</b>',
  rentalId: '00000000-0000-4000-8000-000000000001',
  customerName: 'Beta "Co" & Sons',
  customerGstin: undefined,
  customerAddress: undefined,
  rateBasis: 'daily',
  startOn: '2029-01-01',
  endOn: '2029-01-10',
  lines: [{ businessId: 'GL-000123', model: 'Dell Latitude', serial: 'SN1', recipient: undefined, startOn: '2029-01-01', endOn: '2029-01-10', rateBasis: 'daily', ratePaise: 1_250_000n, periods: 10, subtotalPaise: 12_500_000n, depositPaise: 15_000_000n }],
  totalPaise: 12_500_000n,
  depositPaise: 15_000_000n,
  accepted: false,
};

describe('contract formatting', () => {
  it('GP-035: paise print as rupees with Indian digit grouping', () => {
    expect(formatPaise(12_345_678n)).toBe('₹ 1,23,456.78');
    expect(formatPaise(5n)).toBe('₹ 0.05');
    expect(formatPaise(10_000_000_000_000n)).toBe('₹ 1,00,00,00,00,000.00');
    expect(formatPaise(-250n)).toBe('-₹ 2.50');
  });

  it('GP-035: an ISO date prints as a calendar date with no timezone shift', () => {
    expect(formatDate('2029-01-01')).toBe('1 Jan 2029');
    expect(formatDate('2029-12-31')).toBe('31 Dec 2029');
  });
});

describe('contract template', () => {
  it('DS-060: every customer-controlled value is escaped, and the page allows no script and no network', () => {
    const html = renderContractHtml(data, TERMS_V1, 'file:///fonts/');
    expect(html).not.toContain('<b>Rentals');
    expect(html).toContain('Acme &lt;b&gt;Rentals&lt;/b&gt;');
    expect(html).toContain('Beta &quot;Co&quot; &amp; Sons');
    expect(html).toContain("default-src 'none'");
    expect(html).not.toMatch(/https?:\/\//);
    expect(escapeHtml(`<>&"'`)).toBe('&lt;&gt;&amp;&quot;&#39;');
  });

  it('GP-035: the page states the terms version, the placeholders are filled and acceptance is "Not accepted yet"', () => {
    const html = renderContractHtml(data, TERMS_V1, 'file:///fonts/');
    expect(html).toContain('terms-2026-12');
    expect(html).not.toContain('{{');
    expect(html).toContain('Not accepted yet');
    expect(html).toContain('₹ 1,25,000.00');
    expect(html).toContain('₹ 1,50,000.00');
  });
});
