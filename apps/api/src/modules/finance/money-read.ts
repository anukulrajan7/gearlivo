import { createRoute, z } from '@hono/zod-openapi';
import type { OpenAPIHono } from '@hono/zod-openapi';
import {
  chargeDetailSchema,
  customerBalanceSchema,
  customerStatementSchema,
  pendingChargesSchema,
  problemFor,
  problemSchema,
  receivablesQuerySchema,
  receivablesSchema,
  receivablesSummarySchema,
  rentalMoneySchema,
  statementQuerySchema,
} from '@gearlivo/contracts';
import type { ChargeDetail, RentalMoney, StatementEntry } from '@gearlivo/contracts';
import type { ChargeKind, PaymentMethod } from '@gearlivo/domain';
import type { Context } from 'hono';
import type { AppEnv } from '../../pipeline/context.ts';
import type { Tx } from '../../pipeline/db.ts';
import type { PipelineDeps } from '../../pipeline/deps.ts';
import { effectSql, entryWithOriginalSql, estimatedTotal, loadEstimates, loadTotals, sumsJson, toPaise } from './balance.ts';
import { isSoloCharge, loadActiveMembers, loadChargeDetails } from './charge-store.ts';
import { withReadOnlyOrgTx } from './read-tx.ts';
import { orgToday } from './shared.ts';

// The money reads (RF-038..041, RF-051, RF-057): online only, READ ONLY transactions, never cached and never synced to a device (RF-043).
// "Full" finance.read is the owner's cell; operations holds it for one rental at a time, so every customer-level route refuses them (RF-051).

const problemContent = { 'application/problem+json': { schema: problemSchema } } as const;
const problemHeaders = { 'content-type': 'application/problem+json' };
const noStore = { 'cache-control': 'no-store' };
const fullOnly = { description: 'The full finance.read is required (FORBIDDEN).', content: problemContent };
const rentalLevel = { description: 'finance.read is required (FORBIDDEN).', content: problemContent };
const missing = { description: 'Not in this organization (NOT_FOUND).', content: problemContent };
const customerParam = z.object({ customer_id: z.uuid() });

const balanceRoute = createRoute({
  method: 'get',
  path: '/v1/finance/customers/{customer_id}/balance',
  'x-route-kind': 'staff-read',
  request: { params: customerParam },
  responses: { 200: { description: 'finance.customerBalance (RF-038).', content: { 'application/json': { schema: customerBalanceSchema } } }, 403: fullOnly, 404: missing },
});

const statementRoute = createRoute({
  method: 'get',
  path: '/v1/finance/customers/{customer_id}/statement',
  'x-route-kind': 'staff-read',
  request: { params: customerParam, query: statementQuerySchema },
  responses: {
    200: { description: 'finance.statement: entries by org posting date, newest first, with the running net (RF-039, RF-040).', content: { 'application/json': { schema: customerStatementSchema } } },
    403: fullOnly,
    404: missing,
    422: { description: 'The range ends before it starts (VALIDATION_FAILED).', content: problemContent },
  },
});

const receivablesRoute = createRoute({
  method: 'get',
  path: '/v1/finance/receivables',
  'x-route-kind': 'staff-read',
  request: { query: receivablesQuerySchema },
  responses: { 200: { description: 'finance.receivables: customers who owe, largest due first (RF-041).', content: { 'application/json': { schema: receivablesSchema } } }, 403: fullOnly },
});

const summaryRoute = createRoute({
  method: 'get',
  path: '/v1/finance/receivables/summary',
  'x-route-kind': 'staff-read',
  responses: { 200: { description: 'finance.receivables.summary: count and billed total, no estimates (RF-057).', content: { 'application/json': { schema: receivablesSummarySchema } } }, 403: fullOnly },
});

const rentalMoneyRoute = createRoute({
  method: 'get',
  path: '/v1/rentals/{rental_id}/money',
  'x-route-kind': 'staff-read',
  request: { params: z.object({ rental_id: z.uuid() }) },
  responses: { 200: { description: 'finance.rentalMoney: the money of one rental and nothing of the customer beyond it (RF-051).', content: { 'application/json': { schema: rentalMoneySchema } } }, 403: rentalLevel, 404: missing },
});

const pendingRoute = createRoute({
  method: 'get',
  path: '/v1/finance/charges/pending-approval',
  'x-route-kind': 'staff-read',
  responses: {
    200: { description: "charges.pendingApproval: charges the viewer may approve, plus the viewer's own when they are the only possible approver (RF-057).", content: { 'application/json': { schema: pendingChargesSchema } } },
    403: { description: 'The role holds neither charge.propose nor charge.approve (FORBIDDEN).', content: problemContent },
  },
});

const chargeRoute = createRoute({
  method: 'get',
  path: '/v1/finance/charges/{charge_id}',
  'x-route-kind': 'staff-read',
  request: { params: z.object({ charge_id: z.uuid() }) },
  responses: { 200: { description: 'One charge for the review sheet (RF-061, RF-S08).', content: { 'application/json': { schema: chargeDetailSchema } } }, 403: rentalLevel, 404: missing },
});

async function customerName(tx: Tx, orgId: string, customerId: string): Promise<string | undefined> {
  const { rows } = await tx.query<{ legal_name: string }>('SELECT legal_name FROM customers.customer WHERE org_id = $1 AND id = $2', [orgId, customerId]);
  return rows[0]?.legal_name;
}

async function customerMoney(tx: Tx, orgId: string, customerId: string, today: string) {
  const totals = await loadTotals(tx, orgId, { customerId });
  const estimated = await loadEstimates(tx, orgId, today, { customerIds: [customerId] });
  return { balance: { customer_id: customerId, ...sumsJson(totals), estimated_paise: estimatedTotal(estimated), deposit_held_paise: toPaise(totals.depositHeldPaise) }, estimated: estimated.map((row) => row.item) };
}

interface EntryRow {
  id: string;
  type: StatementEntry['type'];
  original_type: StatementEntry['type'] | null;
  posted_on: string;
  charge_kind: ChargeKind | null;
  charge_id: string | null;
  rental_id: string | null;
  payment_method: PaymentMethod | null;
  payment_reference: string | null;
  received_on: string | null;
  note: string | null;
  reason_code: string | null;
  reverses_entry_id: string | null;
  reversed: boolean;
  effect: string;
}

/** RF-039, RF-040: `posted_on` decides the range, and the running net is counted oldest to newest, then shown newest first. A reversal carries its original's kind, method and reference. */
async function loadStatement(tx: Tx, orgId: string, customerId: string, range: { from: string; to: string }) {
  const opening = await tx.query<{ net: string }>(`SELECT coalesce(sum(${effectSql}), 0)::text AS net FROM ${entryWithOriginalSql} WHERE e.org_id = $1 AND e.customer_id = $2 AND e.posted_on < $3`, [orgId, customerId, range.from]);
  const { rows } = await tx.query<EntryRow>(
    `SELECT e.id, e.type, o.type AS original_type, e.posted_on::text, coalesce(e.charge_kind, o.charge_kind) AS charge_kind, e.charge_id, e.rental_id,
            coalesce(e.payment_method, o.payment_method) AS payment_method, coalesce(e.payment_reference, o.payment_reference) AS payment_reference,
            e.received_on::text, e.note, e.reason_code, e.reverses_entry_id,
            EXISTS (SELECT 1 FROM finance.ledger_entry r WHERE r.org_id = e.org_id AND r.reverses_entry_id = e.id) AS reversed, (${effectSql})::text AS effect
       FROM ${entryWithOriginalSql}
      WHERE e.org_id = $1 AND e.customer_id = $2 AND e.posted_on BETWEEN $3 AND $4 AND coalesce(o.type, e.type) IN ('charge_posted', 'payment_recorded')
      ORDER BY e.posted_on, e.seq`,
    [orgId, customerId, range.from, range.to],
  );
  const openingNet = BigInt(opening.rows[0]?.net ?? '0');
  let net = openingNet;
  const entries = rows.map((row): StatementEntry => {
    net += BigInt(row.effect);
    return {
      entry_id: row.id,
      type: row.type,
      qualifier: (row.original_type ?? row.type) === 'charge_posted' ? 'billed' : 'collected',
      posted_on: row.posted_on,
      charge_kind: row.charge_kind,
      charge_id: row.charge_id,
      rental_id: row.rental_id,
      payment_method: row.payment_method,
      reference: row.payment_reference,
      received_on: row.received_on,
      note: row.note,
      reason_code: row.reason_code,
      reverses_entry_id: row.reverses_entry_id,
      reversed: row.reversed,
      effect_paise: Number(row.effect),
      running_net_paise: toPaise(net),
    };
  });
  return { opening_net_paise: toPaise(openingNet), closing_net_paise: toPaise(net), entries: entries.reverse() };
}

// One row per customer who owes. Shared by the list and the summary so they can never disagree.
const dueByCustomerSql = `SELECT e.customer_id, sum(${effectSql}) AS due, bool_or(e.charge_kind IS NOT DISTINCT FROM 'tax') AS includes_tax
    FROM ${entryWithOriginalSql} WHERE e.org_id = $1 GROUP BY e.customer_id HAVING sum(${effectSql}) > 0`;

function likePattern(text: string | undefined): string | null {
  return text === undefined || text === '' ? null : `%${text.replaceAll(/[\\%_]/g, String.raw`\$&`)}%`;
}

async function loadSummary(tx: Tx, orgId: string, pattern: string | null) {
  const { rows } = await tx.query<{ n: number; total: string; includes_tax: boolean }>(
    `SELECT count(*)::int AS n, coalesce(sum(d.due), 0)::text AS total, coalesce(bool_or(d.includes_tax), false) AS includes_tax
       FROM (${dueByCustomerSql}) d JOIN customers.customer c ON c.org_id = $1 AND c.id = d.customer_id WHERE $2::text IS NULL OR c.legal_name ILIKE $2`,
    [orgId, pattern],
  );
  return { customer_count: rows[0]?.n ?? 0, total_due_paise: toPaise(BigInt(rows[0]?.total ?? '0')), includes_tax: rows[0]?.includes_tax === true };
}

async function loadReceivables(tx: Tx, orgId: string, today: string, query: z.output<typeof receivablesQuerySchema>) {
  const pattern = likePattern(query.q);
  const { rows } = await tx.query<{ customer_id: string; customer_name: string; due: string; last_payment_on: string | null; open_rentals: number }>(
    `SELECT d.customer_id, c.legal_name AS customer_name, d.due::text,
            (SELECT max(coalesce(p.received_on, p.posted_on))::text FROM finance.ledger_entry p
              WHERE p.org_id = $1 AND p.customer_id = d.customer_id AND p.type = 'payment_recorded'
                AND NOT EXISTS (SELECT 1 FROM finance.ledger_entry r WHERE r.org_id = p.org_id AND r.reverses_entry_id = p.id)) AS last_payment_on,
            (SELECT count(*)::int FROM rental.rental r WHERE r.org_id = $1 AND r.customer_id = d.customer_id AND r.status IN ('reserved', 'active', 'partially_returned')) AS open_rentals
       FROM (${dueByCustomerSql}) d JOIN customers.customer c ON c.org_id = $1 AND c.id = d.customer_id
      WHERE $2::text IS NULL OR c.legal_name ILIKE $2
      ORDER BY d.due DESC, d.customer_id LIMIT $3 OFFSET $4`,
    [orgId, pattern, query.limit, query.offset],
  );
  const estimates = rows.length === 0 ? [] : await loadEstimates(tx, orgId, today, { customerIds: rows.map((row) => row.customer_id) });
  return {
    summary: await loadSummary(tx, orgId, pattern),
    items: rows.map((row) => ({
      customer_id: row.customer_id,
      customer_name: row.customer_name,
      due_paise: toPaise(BigInt(row.due)),
      estimated_paise: estimatedTotal(estimates.filter((estimate) => estimate.customerId === row.customer_id)),
      last_payment_on: row.last_payment_on,
      open_rentals: row.open_rentals,
    })),
  };
}

async function loadRentalMoney(tx: Tx, orgId: string, viewerId: string, rentalId: string, today: string): Promise<RentalMoney | undefined> {
  const rental = await tx.query('SELECT 1 FROM rental.rental WHERE org_id = $1 AND id = $2', [orgId, rentalId]);
  if (rental.rows.length === 0) return undefined;
  const totals = await loadTotals(tx, orgId, { rentalId });
  const estimated = await loadEstimates(tx, orgId, today, { rentalId });
  const payments = await tx.query<{ id: string; amount_paise: string; payment_method: PaymentMethod; payment_reference: string | null; received_on: string | null; posted_on: string; note: string | null; reversed: boolean }>(
    `SELECT e.id, e.amount_paise::text, e.payment_method, e.payment_reference, e.received_on::text, e.posted_on::text, e.note,
            EXISTS (SELECT 1 FROM finance.ledger_entry r WHERE r.org_id = e.org_id AND r.reverses_entry_id = e.id) AS reversed
       FROM finance.ledger_entry e WHERE e.org_id = $1 AND e.rental_id = $2 AND e.type = 'payment_recorded' ORDER BY e.seq DESC`,
    [orgId, rentalId],
  );
  return {
    rental_id: rentalId,
    ...sumsJson(totals),
    estimated_paise: estimatedTotal(estimated),
    deposit_held_paise: toPaise(totals.depositHeldPaise),
    charges: await loadChargeDetails(tx, orgId, viewerId, { rentalId }),
    payments: payments.rows.map((row) => ({
      payment_id: row.id,
      amount_paise: Number(row.amount_paise),
      method: row.payment_method,
      reference: row.payment_reference,
      received_on: row.received_on,
      posted_on: row.posted_on,
      note: row.note,
      reversed: row.reversed,
    })),
    estimated: estimated.map((row) => row.item),
  };
}

export function registerMoneyReadRoutes(app: OpenAPIHono<AppEnv>, deps: PipelineDeps): void {
  const problem = (c: Context<AppEnv>, code: 'FORBIDDEN' | 'NOT_FOUND' | 'VALIDATION_FAILED', detail?: string) =>
    problemFor(code, { instance: new URL(c.req.url).pathname, requestId: c.get('requestId'), ...(detail === undefined ? {} : { detail }) });
  const seesAll = (c: Context<AppEnv>): boolean => deps.can(c.get('actor').role, 'finance.read');
  const seesRentals = (c: Context<AppEnv>): boolean => deps.can(c.get('actor').role, 'finance.read', { satisfied: ['rental_level_amounts'] });
  const read = <T>(c: Context<AppEnv>, fn: (tx: Tx, scope: { orgId: string; userId: string; today: string }) => Promise<T>): Promise<T> => {
    const { orgId, userId } = c.get('actor');
    return withReadOnlyOrgTx(deps.pool, { orgId, userId }, async (tx) => fn(tx, { orgId, userId, today: await orgToday(tx, orgId, deps.clock.now()) }));
  };

  app.openapi(balanceRoute, async (c) => {
    if (!seesAll(c)) return c.json(problem(c, 'FORBIDDEN'), 403, problemHeaders);
    const { customer_id: customerId } = c.req.valid('param');
    const money = await read(c, async (tx, { orgId, today }) => ((await customerName(tx, orgId, customerId)) === undefined ? undefined : customerMoney(tx, orgId, customerId, today)));
    return money === undefined ? c.json(problem(c, 'NOT_FOUND'), 404, problemHeaders) : c.json(money.balance, 200, noStore);
  });

  app.openapi(statementRoute, async (c) => {
    if (!seesAll(c)) return c.json(problem(c, 'FORBIDDEN'), 403, problemHeaders);
    const { customer_id: customerId } = c.req.valid('param');
    const range = c.req.valid('query');
    if (range.to < range.from) return c.json(problem(c, 'VALIDATION_FAILED', 'The range ends before it starts'), 422, problemHeaders);
    const statement = await read(c, async (tx, { orgId, today }) => {
      const name = await customerName(tx, orgId, customerId);
      if (name === undefined) return undefined;
      return { customer_id: customerId, customer_name: name, ...range, ...(await loadStatement(tx, orgId, customerId, range)), ...(await customerMoney(tx, orgId, customerId, today)) };
    });
    return statement === undefined ? c.json(problem(c, 'NOT_FOUND'), 404, problemHeaders) : c.json(statement, 200, noStore);
  });

  app.openapi(receivablesRoute, async (c) => {
    if (!seesAll(c)) return c.json(problem(c, 'FORBIDDEN'), 403, problemHeaders);
    const query = c.req.valid('query');
    return c.json(await read(c, (tx, { orgId, today }) => loadReceivables(tx, orgId, today, query)), 200, noStore);
  });

  app.openapi(summaryRoute, async (c) => {
    if (!seesAll(c)) return c.json(problem(c, 'FORBIDDEN'), 403, problemHeaders);
    return c.json(await read(c, (tx, { orgId }) => loadSummary(tx, orgId, null)), 200, noStore);
  });

  app.openapi(rentalMoneyRoute, async (c) => {
    if (!seesRentals(c)) return c.json(problem(c, 'FORBIDDEN'), 403, problemHeaders);
    const { rental_id: rentalId } = c.req.valid('param');
    const money = await read(c, (tx, { orgId, userId, today }) => loadRentalMoney(tx, orgId, userId, rentalId, today));
    return money === undefined ? c.json(problem(c, 'NOT_FOUND'), 404, problemHeaders) : c.json(money, 200, noStore);
  });

  // Registered before /charges/{charge_id}, so the fixed path wins.
  app.openapi(pendingRoute, async (c) => {
    const actor = c.get('actor');
    const mayApprove = deps.can(actor.role, 'charge.approve', { satisfied: ['not_proposer_or_solo'] });
    if (!mayApprove && !deps.can(actor.role, 'charge.propose')) return c.json(problem(c, 'FORBIDDEN'), 403, problemHeaders);
    if (!mayApprove) return c.json({ items: [] }, 200, noStore);
    const showAmount = seesRentals(c);
    const items = await read(c, async (tx, { orgId, userId }) => {
      const pending = await tx.query<{ id: string; kind: ChargeKind; rental_id: string; created_at: Date; proposed_by: string; amount_paise: string }>(
        `SELECT c.id, c.kind, c.rental_id, c.created_at, c.proposed_by, c.amount_paise::text
           FROM finance.charge c JOIN rental.rental r ON r.org_id = c.org_id AND r.id = c.rental_id
          WHERE c.org_id = $1 AND c.state = 'proposed' AND r.status <> 'cancelled' ORDER BY c.created_at, c.id`,
        [orgId],
      );
      const solo = isSoloCharge(userId, await loadActiveMembers(tx));
      return pending.rows
        .filter((row) => row.proposed_by !== userId || solo)
        .map((row) => ({
          charge_id: row.id,
          kind: row.kind,
          rental_id: row.rental_id,
          since: row.created_at.toISOString(),
          solo_eligible: row.proposed_by === userId,
          ...(showAmount ? { amount_paise: Number(row.amount_paise) } : {}),
        }));
    });
    return c.json({ items }, 200, noStore);
  });

  app.openapi(chargeRoute, async (c) => {
    if (!seesRentals(c)) return c.json(problem(c, 'FORBIDDEN'), 403, problemHeaders);
    const { charge_id: chargeId } = c.req.valid('param');
    const found: ChargeDetail[] = await read(c, (tx, { orgId, userId }) => loadChargeDetails(tx, orgId, userId, { chargeId }));
    const charge = found[0];
    return charge === undefined ? c.json(problem(c, 'NOT_FOUND'), 404, problemHeaders) : c.json(charge, 200, noStore);
  });
}
