import { useMemo } from 'react';
import type {
  ChargeDetail,
  CustomerBalance,
  CustomerStatement,
  ExtensionPreview,
  InvoiceDetail,
  InvoiceDownload,
  InvoiceList,
  LatePreview,
  PendingCharges,
  Receivables,
  ReceivablesSummary,
  RentalMoney,
  ServicePreview,
} from '@gearlivo/contracts';
import { canDo } from '../core/can.ts';
import { createMoneyCommands } from '../core/commands/money-commands.ts';
import type { MoneyCommands } from '../core/commands/money-commands.ts';
import { createMoneyReads } from '../core/read/money-reads.ts';
import type { InvoiceFilter, MoneyReads, ReceivablesFilter, StatementRange } from '../core/read/money-reads.ts';
import type { ReadResult } from '../core/read/read-api.ts';
import { useSession } from './hooks.ts';
import { useSdk } from './provider.ts';
import { useServerRead } from './slice2-hooks.ts';
import type { ServerRead } from './slice2-hooks.ts';

const idle = { kind: 'unavailable' } as const;

export function useMoneyCommands(): MoneyCommands {
  const { commands } = useSdk();
  return useMemo(() => createMoneyCommands(commands), [commands]);
}

export interface MoneyAbilities {
  /** The full ledger: statement, receivables, customer balance (RF-051). */
  readonly readLedger: boolean;
  readonly readRentalMoney: boolean;
  readonly proposeCharge: boolean;
  // "Possible": the role could do this for some charge. The server re-checks who proposed it (WSP-055).
  readonly approveChargePossible: boolean;
  /** An owner rejects any proposal; operations only withdraws its own (RF-027). */
  readonly rejectAnyCharge: boolean;
  readonly withdrawOwnCharge: boolean;
  readonly reverseCharge: boolean;
  /** False for operations, who must open the payment form from a rental (RF-030). */
  readonly recordCustomerPayment: boolean;
  readonly recordRentalPayment: boolean;
  readonly reversePayment: boolean;
  readonly draftCustomerInvoice: boolean;
  readonly draftRentalInvoice: boolean;
}

// STD-SDK-07: the same can() as the server, for hiding a control.
export function useMoneyAbilities(): MoneyAbilities {
  const { role } = useSession();
  return useMemo(
    () => ({
      readLedger: canDo(role, 'finance.read'),
      readRentalMoney: canDo(role, 'finance.read', { satisfied: ['rental_level_amounts'] }),
      proposeCharge: canDo(role, 'charge.propose'),
      approveChargePossible: canDo(role, 'charge.approve', { satisfied: ['not_proposer_or_solo'] }),
      rejectAnyCharge: canDo(role, 'charge.reject', { satisfied: ['not_proposer'] }),
      withdrawOwnCharge: canDo(role, 'charge.reject', { satisfied: ['own_proposal', 'not_proposer'] }),
      reverseCharge: canDo(role, 'charge.reverse'),
      recordCustomerPayment: canDo(role, 'payment.record'),
      recordRentalPayment: canDo(role, 'payment.record', { satisfied: ['rental_named'] }),
      reversePayment: canDo(role, 'payment.reverse'),
      draftCustomerInvoice: canDo(role, 'invoice.manage'),
      draftRentalInvoice: canDo(role, 'invoice.manage', { satisfied: ['one_rental'] }),
    }),
    [role],
  );
}

/** One online read, run again when `key` changes; `undefined` input means "not ready yet", and nothing is sent. */
function useMoneyRead<T, I>(name: string, input: I | undefined, load: (reads: MoneyReads, input: I) => Promise<ReadResult<T>>): ServerRead<T> {
  const { reads } = useSdk();
  const money = useMemo(() => createMoneyReads(reads), [reads]);
  return useServerRead(`${name}.${JSON.stringify(input ?? null)}`, () => (input === undefined ? Promise.resolve(idle) : load(money, input)), undefined, input !== undefined);
}

export function useCustomerBalance(customerId: string | undefined): ServerRead<CustomerBalance> {
  return useMoneyRead('finance.balance', customerId, (reads, id) => reads.customerBalance(id));
}

export function useCustomerStatement(customerId: string, range: StatementRange): ServerRead<CustomerStatement> {
  return useMoneyRead('finance.statement', { customerId, from: range.from, to: range.to }, (reads, input) => reads.customerStatement(input.customerId, input));
}

export function useReceivables(filter: ReceivablesFilter = {}): ServerRead<Receivables> {
  return useMoneyRead('finance.receivables', { q: filter.q, limit: filter.limit, offset: filter.offset }, (reads, input) => reads.receivables(input));
}

export function useReceivablesSummary(): ServerRead<ReceivablesSummary> {
  return useMoneyRead('finance.receivables.summary', true, (reads) => reads.receivablesSummary());
}

export function useRentalMoney(rentalId: string | undefined): ServerRead<RentalMoney> {
  return useMoneyRead('finance.rentalMoney', rentalId, (reads, id) => reads.rentalMoney(id));
}

export function useCharge(chargeId: string | undefined): ServerRead<ChargeDetail> {
  return useMoneyRead('finance.charge', chargeId, (reads, id) => reads.charge(id));
}

export function usePendingCharges(): ServerRead<PendingCharges> {
  return useMoneyRead('charges.pendingApproval', true, (reads) => reads.pendingCharges());
}

export function useInvoices(filter: InvoiceFilter): ServerRead<InvoiceList> {
  return useMoneyRead('finance.invoices', { customerId: filter.customerId, rentalId: filter.rentalId, limit: filter.limit, offset: filter.offset }, (reads, input) => reads.invoices(input));
}

export function useInvoice(invoiceId: string | undefined): ServerRead<InvoiceDetail> {
  return useMoneyRead('finance.invoice', invoiceId, (reads, id) => reads.invoice(id));
}

/** Returns a function, not a value: the link expires after two minutes, so it is asked for on the click. */
export function useInvoiceDownload(): (invoiceId: string) => Promise<ReadResult<InvoiceDownload>> {
  const { reads } = useSdk();
  return useMemo(() => {
    const money = createMoneyReads(reads);
    return (invoiceId) => money.invoiceDownload(invoiceId);
  }, [reads]);
}

export function useLatePreview(rentalLineId: string | undefined): ServerRead<LatePreview> {
  return useMoneyRead('pricing.preview.late', rentalLineId, (reads, id) => reads.latePreview(id));
}

export function useServicePreview(amountPaise: number | undefined): ServerRead<ServicePreview> {
  return useMoneyRead('pricing.preview.service', amountPaise, (reads, amount) => reads.servicePreview(amount));
}

export function useExtensionPreview(input: { readonly rentalLineId: string; readonly newEndOn: string } | undefined): ServerRead<ExtensionPreview> {
  return useMoneyRead('pricing.preview.extension', input, (reads, value) => reads.extensionPreview(value.rentalLineId, value.newEndOn));
}
