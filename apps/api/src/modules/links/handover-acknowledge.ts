import { z } from 'zod';
import { defineLinkCommand } from './define-link-command.ts';
import { fail } from './shared.ts';

// GP-016..018: the acknowledgement itself (custody to the recipient, method link_ack) is built by S2-T7. Until then the endpoint exists with its
// purpose, operation and consume flag, passes checks 1 to 7, and answers a typed 501. It rolls back before anything is written, so it spends no use.
export const handoverAcknowledge = defineLinkCommand({
  type: 'handover.acknowledge',
  purpose: 'handover_ack',
  operation: 'acknowledge',
  consumes: true,
  schema: z.strictObject({}),
  effects: () => Promise.resolve(fail('LINK_ACTION_NOT_AVAILABLE')),
});
