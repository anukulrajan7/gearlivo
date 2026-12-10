import { z } from 'zod';
import { problemSchema } from './errors.ts';

export const maxBatchSize = 100;

export const commandEnvelopeSchema = z.object({
  command_id: z.uuid(),
  org_id: z.uuid(),
  actor_id: z.uuid(),
  device_id: z.string().min(1).max(128),
  type: z.string().min(1).max(128),
  schema_version: z.number().int().min(1),
  payload: z.unknown(),
  payload_hash: z.string().regex(/^[0-9a-f]{64}$/),
  client_created_at: z.iso.datetime({ offset: true }),
});

export type CommandEnvelope = z.infer<typeof commandEnvelopeSchema>;

// Each item is parsed one by one by the server, so one bad item cannot turn the batch into a 4xx (STD-API-14).
export const batchRequestSchema = z.object({
  commands: z.array(z.unknown()).min(1).max(maxBatchSize),
});

export type BatchRequest = z.infer<typeof batchRequestSchema>;

const syncedResult = z.object({
  index: z.number().int().min(0),
  command_id: z.string(),
  status: z.literal('synced'),
  result: z.record(z.string(), z.unknown()),
});

const rejectedResult = z.object({
  index: z.number().int().min(0),
  command_id: z.string().nullable(),
  status: z.literal('rejected'),
  problem: problemSchema,
});

export const commandResultSchema = z.discriminatedUnion('status', [syncedResult, rejectedResult]);

export type CommandResult = z.infer<typeof commandResultSchema>;

export const batchResponseSchema = z.object({ results: z.array(commandResultSchema) });

export type BatchResponse = z.infer<typeof batchResponseSchema>;
