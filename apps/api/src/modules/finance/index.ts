import type { AnyCommand } from '../../pipeline/define-command.ts';
import { chargeApprove, chargePropose, chargeReject, chargeReverse } from './commands/charge.ts';
import { invoiceCreateDraft, invoiceRenderPdf } from './commands/invoice.ts';
import { paymentRecord, paymentReverse } from './commands/payment.ts';
import { pricePolicyCreate, pricePolicySupersede } from './commands/price-policy.ts';

export { postLedgerEntry, postRentCharges, reverseCharge, reverseLedgerEntry, reverseRentCharges } from './ledger.ts';
export type { EntryMeta, PostedRef, RentOptions, RentPosting, RentPostingReason } from './ledger.ts';
export { computeRentalPreview, registerFinanceReadRoutes } from './pricing-read.ts';
export { registerInvoicePdfRoute, registerInvoiceReadRoutes } from './invoice-read.ts';
export { withReadOnlyOrgTx } from './read-tx.ts';
export { lockPaymentReference } from './balance.ts';
export { itemHasLiveCharge, lockRecoveryItems } from './charge-store.ts';
export type { PostingContext } from './shared.ts';
export { approverScope, fail, orgToday, postingContext, writeAudit } from './shared.ts';

export function createFinanceCommands(): AnyCommand[] {
  return [pricePolicyCreate, pricePolicySupersede, chargePropose, chargeApprove, chargeReject, chargeReverse, paymentRecord, paymentReverse, invoiceCreateDraft, invoiceRenderPdf];
}
