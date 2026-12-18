import type { AnyCommand } from '../../pipeline/define-command.ts';
import { createContactChangePropose, createContactResendVerification, createContactVerify } from './commands/contact.ts';
import { createCustomerCreate, createCustomerUpdate } from './commands/customer.ts';
import { createRecipientCreate, createRecipientDeactivate, createRecipientUpdate } from './commands/recipient.ts';
import type { CustomerDeps } from './shared.ts';

export type { CustomerDeps } from './shared.ts';
export { assertRecipientLinkable, readContactHistory, requireVerifiedContact, resolveContact } from './contacts.ts';
export type { ContactHistoryRow, ReadContext, ResolvedContact } from './contacts.ts';

export function createCustomerCommands(deps: CustomerDeps): AnyCommand[] {
  return [
    createCustomerCreate(deps),
    createCustomerUpdate(deps),
    createRecipientCreate(deps),
    createRecipientUpdate(deps),
    createRecipientDeactivate(),
    createContactChangePropose(deps),
    createContactVerify(deps),
    createContactResendVerification(deps),
  ];
}
