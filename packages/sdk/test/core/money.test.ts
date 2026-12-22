import { describe, expect, it } from 'vitest';
import { createCommandClient } from '../../src/core/commands/client.ts';
import { createMoneyCommands } from '../../src/core/commands/money-commands.ts';
import { createMoneyReads } from '../../src/core/read/money-reads.ts';
import { createReadApi } from '../../src/core/read/read-api.ts';
import { batchSynced, createHarness, networkError, respond, scriptedHttp, stubSession } from '../support/harness.ts';

const uuid = '00000000-0000-4000-8000-000000000001';

function moneyCommands(h: ReturnType<typeof createHarness>) {
  return createMoneyCommands(
    createCommandClient({ adapter: h.adapter, http: h.http, session: h.session, flags: h.flags, statusBook: h.statusBook, clock: h.clock, ids: h.ids, clockOffset: h.clockOffset, deviceId: 'device-1', uploader: h.uploader }),
  );
}

describe('money commands (RF-019, RF-043)', () => {
  it('RF-019: every money command answers OFFLINE_REQUIRED offline, and nothing is queued or sent', async () => {
    const h = createHarness();
    h.adapter.setStatus({ connected: false });
    const { charge, payment, invoice } = moneyCommands(h);
    const outcomes = await Promise.all([
      charge.propose({ rental_id: uuid, kind: 'service', amount_paise: 100 }),
      charge.approve({ charge_id: uuid }),
      charge.reject({ charge_id: uuid, reason_code: 'waived' }),
      charge.reverse({ charge_id: uuid, reason_code: 'wrong_amount' }),
      payment.record({ rental_id: uuid, amount_paise: 100, method: 'cash', received_on: '2026-12-22' }),
      payment.reverse({ payment_id: uuid, reason_code: 'duplicate' }),
      invoice.createDraft({ customer_id: uuid, charge_ids: [uuid] }),
      invoice.renderPdf({ invoice_id: uuid }),
    ]);
    expect(outcomes.map((outcome) => outcome.kind)).toEqual(Array<string>(8).fill('OFFLINE_REQUIRED'));
    expect(await h.adapter.queue.list()).toEqual([]);
    expect(h.http.requests).toEqual([]);
  });

  it('RF-030: a payload that breaks the contract is refused before anything is sent', async () => {
    const h = createHarness({ script: [batchSynced({ ok: true })] });
    const outcome = await moneyCommands(h).payment.record({ amount_paise: 0, method: 'upi', received_on: '2026-12-22' });
    expect(outcome.kind).toBe('invalid');
    expect(h.http.requests).toEqual([]);
  });
});

describe('money reads (RF-038..043, RF-057)', () => {
  it('RF-041: the filter becomes an escaped query, and empty values are left out', async () => {
    const body = { summary: { customer_count: 0, total_due_paise: 0, includes_tax: false }, items: [] };
    const http = scriptedHttp([respond(200, body), respond(200, body)]);
    const reads = createMoneyReads(createReadApi({ http, session: stubSession() }));
    expect((await reads.receivables({ q: 'A & B', limit: 20, offset: 0 })).kind).toBe('ok');
    await reads.receivables({ q: '' });
    expect(http.requests.map((request) => request.path)).toEqual(['/v1/finance/receivables?q=A+%26+B&limit=20&offset=0', '/v1/finance/receivables']);
  });

  it('RF-044, RF-047: invoice reads use the filter and the draft id', async () => {
    const http = scriptedHttp([respond(200, { items: [] }), respond(404)]);
    const reads = createMoneyReads(createReadApi({ http, session: stubSession() }));
    expect((await reads.invoices({ rentalId: uuid })).kind).toBe('ok');
    await reads.invoiceDownload(uuid);
    expect(http.requests.map((request) => request.path)).toEqual([`/v1/finance/invoices?rental_id=${uuid}`, `/v1/finance/invoices/${uuid}/pdf`]);
  });

  it('RF-014: a preview posts its body with the bearer', async () => {
    const http = scriptedHttp([respond(200, { qualifier: 'estimated', amount_paise: 100, approval: { required: false, reason: 'below_threshold', threshold_paise: 200_000, policy_version: 1 } })]);
    const result = await createMoneyReads(createReadApi({ http, session: stubSession() })).servicePreview(100);
    expect(result.kind).toBe('ok');
    expect(http.requests[0]).toMatchObject({ method: 'POST', path: '/v1/pricing/preview/service', body: { amount_paise: 100 }, bearer: 'jwt-1' });
  });

  it('RF-043, RF-051: a dead network reads offline and a 403 reads forbidden', async () => {
    const reads = createMoneyReads(createReadApi({ http: scriptedHttp([networkError, respond(403)]), session: stubSession() }));
    expect((await reads.customerStatement(uuid, { from: '2026-12-01', to: '2026-12-31' })).kind).toBe('offline');
    expect((await reads.customerBalance(uuid)).kind).toBe('forbidden');
  });
});
