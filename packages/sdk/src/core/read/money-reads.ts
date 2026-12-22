import {
  chargeDetailSchema,
  customerBalanceSchema,
  customerStatementSchema,
  extensionPreviewResultSchema,
  latePreviewResultSchema,
  pendingChargesSchema,
  receivablesSchema,
  receivablesSummarySchema,
  rentalMoneySchema,
  servicePreviewResultSchema,
} from '@gearlivo/contracts';
import type {
  ChargeDetail,
  CustomerBalance,
  CustomerStatement,
  ExtensionPreview,
  LatePreview,
  PendingCharges,
  Receivables,
  ReceivablesSummary,
  RentalMoney,
  ServicePreview,
} from '@gearlivo/contracts';
import type { ReadApi, ReadResult } from './read-api.ts';

export interface StatementRange {
  readonly from: string;
  readonly to: string;
}

export interface ReceivablesFilter {
  readonly q?: string | undefined;
  readonly limit?: number | undefined;
  readonly offset?: number | undefined;
}

// RF-043: ledger reads are online only. Nothing here is stored on the device; offline they answer `offline` and the screen says it needs a connection.
export interface MoneyReads {
  customerBalance(customerId: string): Promise<ReadResult<CustomerBalance>>;
  customerStatement(customerId: string, range: StatementRange): Promise<ReadResult<CustomerStatement>>;
  receivables(filter: ReceivablesFilter): Promise<ReadResult<Receivables>>;
  receivablesSummary(): Promise<ReadResult<ReceivablesSummary>>;
  rentalMoney(rentalId: string): Promise<ReadResult<RentalMoney>>;
  charge(chargeId: string): Promise<ReadResult<ChargeDetail>>;
  pendingCharges(): Promise<ReadResult<PendingCharges>>;
  latePreview(rentalLineId: string): Promise<ReadResult<LatePreview>>;
  servicePreview(amountPaise: number): Promise<ReadResult<ServicePreview>>;
  extensionPreview(rentalLineId: string, newEndOn: string): Promise<ReadResult<ExtensionPreview>>;
}

function queryString(values: Readonly<Record<string, string | number | undefined>>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) if (value !== undefined && value !== '') params.set(key, String(value));
  const text = params.toString();
  return text === '' ? '' : `?${text}`;
}

export function createMoneyReads(api: Pick<ReadApi, 'get' | 'post'>): MoneyReads {
  const id = encodeURIComponent;
  return {
    customerBalance: (customerId) => api.get(`/v1/finance/customers/${id(customerId)}/balance`, customerBalanceSchema),
    customerStatement: (customerId, range) => api.get(`/v1/finance/customers/${id(customerId)}/statement${queryString({ from: range.from, to: range.to })}`, customerStatementSchema),
    receivables: (filter) => api.get(`/v1/finance/receivables${queryString({ q: filter.q, limit: filter.limit, offset: filter.offset })}`, receivablesSchema),
    receivablesSummary: () => api.get('/v1/finance/receivables/summary', receivablesSummarySchema),
    rentalMoney: (rentalId) => api.get(`/v1/rentals/${id(rentalId)}/money`, rentalMoneySchema),
    charge: (chargeId) => api.get(`/v1/finance/charges/${id(chargeId)}`, chargeDetailSchema),
    pendingCharges: () => api.get('/v1/finance/charges/pending-approval', pendingChargesSchema),
    latePreview: (rentalLineId) => api.post('/v1/pricing/preview/late', { rental_line_id: rentalLineId }, latePreviewResultSchema),
    servicePreview: (amountPaise) => api.post('/v1/pricing/preview/service', { amount_paise: amountPaise }, servicePreviewResultSchema),
    extensionPreview: (rentalLineId, newEndOn) => api.post('/v1/pricing/preview/extension', { rental_line_id: rentalLineId, new_end_on: newEndOn }, extensionPreviewResultSchema),
  };
}
