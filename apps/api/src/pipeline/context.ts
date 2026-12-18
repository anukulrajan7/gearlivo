import type { AuthenticatedActor } from './authenticator.ts';

export interface AppEnv {
  Variables: {
    requestId: string;
    actor: AuthenticatedActor;
  };
}

export type PipelineStep =
  | 'authenticate'
  | 'org-check'
  | 'idempotency-lookup'
  | 'can'
  | 'validate'
  | 'transaction'
  | 'tx:set-context'
  | 'tx:rules'
  | 'tx:outbox'
  | 'tx:command-log'
  | 'tx:rollback'
  | 'tx:on-rejected'
  | 'tx:rejection-log'
  | 'audit-denied'
  | 'respond';

export type Trace = (step: PipelineStep) => void;
