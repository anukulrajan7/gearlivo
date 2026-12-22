import { chargeApproveSchema, chargeProposeSchema, chargeRejectSchema, chargeReverseSchema, invoiceCreateDraftSchema, invoiceRenderPdfSchema, paymentRecordSchema, paymentReverseSchema } from '@gearlivo/contracts';
import type { CommandClient } from './client.ts';
import { wrapSlice2Command } from './slice2-commands.ts';

export type MoneyCommands = ReturnType<typeof createMoneyCommands>;

// RF-019: every money command is online-only. Offline it answers OFFLINE_REQUIRED and nothing is queued.
export function createMoneyCommands(client: Pick<CommandClient, 'submit'>) {
  return {
    charge: {
      propose: wrapSlice2Command(client, 'charge.propose', chargeProposeSchema),
      approve: wrapSlice2Command(client, 'charge.approve', chargeApproveSchema),
      reject: wrapSlice2Command(client, 'charge.reject', chargeRejectSchema),
      reverse: wrapSlice2Command(client, 'charge.reverse', chargeReverseSchema),
    },
    payment: {
      record: wrapSlice2Command(client, 'payment.record', paymentRecordSchema),
      reverse: wrapSlice2Command(client, 'payment.reverse', paymentReverseSchema),
    },
    invoice: {
      createDraft: wrapSlice2Command(client, 'invoice.createDraft', invoiceCreateDraftSchema),
      renderPdf: wrapSlice2Command(client, 'invoice.renderPdf', invoiceRenderPdfSchema),
    },
  } as const;
}
