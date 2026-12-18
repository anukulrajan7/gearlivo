import {
  commandRegistry,
  contactChangeProposeSchema,
  contactResendVerificationSchema,
  contactVerifySchema,
  customerCreateSchema,
  customerUpdateSchema,
  recipientCreateSchema,
  recipientDeactivateSchema,
  recipientUpdateSchema,
  depositAdjustApproveSchema,
  depositAdjustProposeSchema,
  depositAdjustRejectSchema,
  depositRecordSchema,
  depositReleaseSchema,
  handoverAcknowledgeOnDeviceSchema,
  handoverRecordAccessoriesSchema,
  handoverRemoveScanSchema,
  handoverScanOutSchema,
  handoverWaiveSchema,
  inspectionMarkReadySchema,
  inspectionRecordSchema,
  pricePolicyCreateSchema,
  pricePolicySupersedeSchema,
  rentalCancelApproveSchema,
  rentalCancelSchema,
  rentalCreateDraftSchema,
  rentalReserveSchema,
  returnRecordAccessoriesSchema,
  returnScanInSchema,
} from '@gearlivo/contracts';
import type { CommandType } from '@gearlivo/contracts';
import type { CommandClient, SubmitOptions, SubmitOutcome } from './client.ts';

export type Slice2Outcome =
  | Exclude<SubmitOutcome, { readonly kind: 'needs-connection' }>
  // CMD-005: an online-only command is refused offline and is never queued.
  | { readonly kind: 'OFFLINE_REQUIRED' }
  // The payload failed the contract schema; nothing was sent or enqueued.
  | { readonly kind: 'invalid'; readonly issues: readonly { readonly path: string; readonly message: string }[] };

export interface Slice2Command<P> {
  (payload: P, options?: SubmitOptions): Promise<Slice2Outcome>;
  readonly commandType: CommandType;
}

interface Parser<P> {
  safeParse(value: unknown): { readonly success: true; readonly data: P } | { readonly success: false; readonly error: { readonly issues: readonly { readonly path: readonly PropertyKey[]; readonly message: string }[] } };
}

type PayloadOf<S> = S extends Parser<infer P> ? P : never;

export type Slice2Commands = ReturnType<typeof createSlice2Commands>;

// CMD-001, CMD-005, CMD-010: parse the payload with the contract schema, then hand it to the one command client. A retry passes back the `commandId` of the first outcome.
export function wrapSlice2Command<S extends Parser<unknown>>(client: Pick<CommandClient, 'submit'>, type: CommandType, schema: S): Slice2Command<PayloadOf<S>> {
  const kind = commandRegistry[type];
  if (kind !== 'online-only' && kind !== 'offline-capable') throw new Error(`${type} is not a pipeline command`);
  const run = async (payload: PayloadOf<S>, options?: SubmitOptions): Promise<Slice2Outcome> => {
    const parsed = schema.safeParse(payload);
    if (!parsed.success) return { kind: 'invalid', issues: parsed.error.issues.map((issue) => ({ path: issue.path.map(String).join('.'), message: issue.message })) };
    const outcome = await client.submit(type, parsed.data, options);
    return outcome.kind === 'needs-connection' ? { kind: 'OFFLINE_REQUIRED' } : outcome;
  };
  return Object.assign(run, { commandType: type });
}

export function createSlice2Commands(client: Pick<CommandClient, 'submit'>) {
  const wrap = <S extends Parser<unknown>>(type: CommandType, schema: S): Slice2Command<PayloadOf<S>> => wrapSlice2Command(client, type, schema);
  return {
    rental: {
      createDraft: wrap('rental.createDraft', rentalCreateDraftSchema),
      reserve: wrap('rental.reserve', rentalReserveSchema),
      cancel: wrap('rental.cancel', rentalCancelSchema),
      cancelApprove: wrap('rental.cancel.approve', rentalCancelApproveSchema),
    },
    handover: {
      scanOut: wrap('handover.scanOut', handoverScanOutSchema),
      removeScan: wrap('handover.removeScan', handoverRemoveScanSchema),
      recordAccessories: wrap('handover.recordAccessories', handoverRecordAccessoriesSchema),
      waive: wrap('handover.waive', handoverWaiveSchema),
      acknowledgeOnDevice: wrap('handover.acknowledgeOnDevice', handoverAcknowledgeOnDeviceSchema),
    },
    deposit: {
      record: wrap('deposit.record', depositRecordSchema),
      release: wrap('deposit.release', depositReleaseSchema),
      adjustPropose: wrap('deposit.adjust.propose', depositAdjustProposeSchema),
      adjustApprove: wrap('deposit.adjust.approve', depositAdjustApproveSchema),
      adjustReject: wrap('deposit.adjust.reject', depositAdjustRejectSchema),
    },
    // --- return (S2-T8) ---
    return: {
      scanIn: wrap('return.scanIn', returnScanInSchema),
      recordAccessories: wrap('return.recordAccessories', returnRecordAccessoriesSchema),
    },
    inspection: {
      record: wrap('inspection.record', inspectionRecordSchema),
      markReady: wrap('inspection.markReady', inspectionMarkReadySchema),
    },
    // --- rates (S2-T16) ---
    pricePolicy: {
      create: wrap('pricePolicy.create', pricePolicyCreateSchema),
      supersede: wrap('pricePolicy.supersede', pricePolicySupersedeSchema),
    },
    // --- customers (S2-T15) ---
    customer: {
      create: wrap('customer.create', customerCreateSchema),
      update: wrap('customer.update', customerUpdateSchema),
    },
    recipient: {
      create: wrap('recipient.create', recipientCreateSchema),
      update: wrap('recipient.update', recipientUpdateSchema),
      deactivate: wrap('recipient.deactivate', recipientDeactivateSchema),
    },
    contact: {
      proposeChange: wrap('contact.change.propose', contactChangeProposeSchema),
      verify: wrap('contact.verify', contactVerifySchema),
      resendVerification: wrap('contact.resendVerification', contactResendVerificationSchema),
    },
  } as const;
}
