import { contractDownloadSchema, depositPendingAdjustmentsSchema, pricePolicyListSchema, priceSnapshotSchema, problemSchema, rentalCancellationSchema, rentalDepositSchema } from '@gearlivo/contracts';
import type { DepositPendingAdjustments, PricePolicyList, PriceSnapshotJson, PricingPreview, RentalCancellation, RentalDeposit } from '@gearlivo/contracts';
import type { SessionPort } from '../auth/session.ts';
import type { HttpTransport } from '../http.ts';

export type ContractDownload = ReturnType<typeof contractDownloadSchema.parse>;

// `offline` is a dead network, `forbidden` a 403 (hide the control, STD-WEB-09), `missing` a 404 (for the contract: not rendered yet, GP-035).
export type ReadResult<T> =
  | { readonly kind: 'ok'; readonly data: T }
  | { readonly kind: 'offline' }
  | { readonly kind: 'forbidden' }
  | { readonly kind: 'missing' }
  | { readonly kind: 'unauthenticated' }
  | { readonly kind: 'unavailable' };

export interface SchemaLike<T> {
  safeParse(value: unknown): { readonly success: true; readonly data: T } | { readonly success: false };
}

// The staff online reads (route kind `staff-read`): they have no replica rows, so they go through the same bearer and transport as commands.
// --- rates (S2-T16) ---
// RF-007, RF-011: a refused preview (NO_PRICE_POLICY, VALIDATION_FAILED, NOT_FOUND) is an answer, not a failure, so the screen can say which line has no price.
export type PreviewOutcome = { readonly kind: 'priced'; readonly snapshot: PriceSnapshotJson } | { readonly kind: 'refused'; readonly code: string; readonly detail: string | undefined };

export interface ReadApi {
  get<T>(path: string, schema: SchemaLike<T>): Promise<ReadResult<T>>;
  /** A read that needs a body (the previews). It never writes. */
  post<T>(path: string, body: unknown, schema: SchemaLike<T>): Promise<ReadResult<T>>;
  pendingDepositAdjustments(): Promise<ReadResult<DepositPendingAdjustments>>;
  contractDownload(rentalId: string): Promise<ReadResult<ContractDownload>>;
  // --- rates (S2-T16) ---
  pricePolicies(): Promise<ReadResult<PricePolicyList>>;
  pricingPreview(input: PricingPreview): Promise<ReadResult<PreviewOutcome>>;
  // --- rentals (S2-T16) ---
  rentalDeposit(rentalId: string): Promise<ReadResult<RentalDeposit>>;
  rentalCancellation(rentalId: string): Promise<ReadResult<RentalCancellation>>;
}

export interface ReadApiDeps {
  readonly http: HttpTransport;
  readonly session: SessionPort;
}

export function createReadApi(deps: ReadApiDeps): ReadApi {
  async function read<T>(request: { readonly method: 'GET' | 'POST'; readonly path: string; readonly body?: unknown }, schema: SchemaLike<T>): Promise<ReadResult<T>> {
    const bearer = await deps.session.getAccessToken();
    const result = await deps.http.send({ ...request, bearer });
    if (result.kind === 'network-error') return { kind: 'offline' };
    if (result.status === 401) return { kind: 'unauthenticated' };
    if (result.status === 403) return { kind: 'forbidden' };
    if (result.status === 404) return { kind: 'missing' };
    const parsed = result.status === 200 ? schema.safeParse(result.body) : undefined;
    return parsed?.success ? { kind: 'ok', data: parsed.data } : { kind: 'unavailable' };
  }
  const get = <T>(path: string, schema: SchemaLike<T>): Promise<ReadResult<T>> => read({ method: 'GET', path }, schema);
  const post = <T>(path: string, body: unknown, schema: SchemaLike<T>): Promise<ReadResult<T>> => read({ method: 'POST', path, body }, schema);
  // --- rates (S2-T16) ---
  async function pricingPreview(input: PricingPreview): Promise<ReadResult<PreviewOutcome>> {
    const bearer = await deps.session.getAccessToken();
    const result = await deps.http.send({ method: 'POST', path: '/v1/pricing/preview', body: input, bearer });
    if (result.kind === 'network-error') return { kind: 'offline' };
    if (result.status === 401) return { kind: 'unauthenticated' };
    if (result.status === 403) return { kind: 'forbidden' };
    if (result.status === 404 || result.status === 422) {
      const problem = problemSchema.safeParse(result.body);
      return problem.success ? { kind: 'ok', data: { kind: 'refused', code: problem.data.code, detail: problem.data.detail } } : { kind: 'unavailable' };
    }
    const parsed = result.status === 200 ? priceSnapshotSchema.safeParse(result.body) : undefined;
    return parsed?.success ? { kind: 'ok', data: { kind: 'priced', snapshot: parsed.data } } : { kind: 'unavailable' };
  }
  return {
    get,
    post,
    pricePolicies: () => get('/v1/pricing/policies', pricePolicyListSchema),
    pricingPreview,
    rentalDeposit: (rentalId) => get(`/v1/rentals/${encodeURIComponent(rentalId)}/deposit`, rentalDepositSchema),
    rentalCancellation: (rentalId) => get(`/v1/rentals/${encodeURIComponent(rentalId)}/cancellation`, rentalCancellationSchema),
    pendingDepositAdjustments: () => get('/v1/deposits/pending-adjustments', depositPendingAdjustmentsSchema),
    contractDownload: (rentalId) => get(`/v1/rentals/${encodeURIComponent(rentalId)}/contract`, contractDownloadSchema),
  };
}
