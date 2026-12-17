export type ResponseClass = 'transient' | 'reject-all' | 'unexpected';

// Whole-request answers other than 200, 401 and 426 (CMD-018). Only a status that clearly says "this request can never work" rejects rows.
// Anything unlisted (404, 405, 409 ...) may be a proxy or deploy fault, so the rows are kept: retry, then pause.
export function responseClass(status: number): ResponseClass {
  if (status === 408 || status === 429 || status >= 500) return 'transient';
  if (status === 400 || status === 403 || status === 413 || status === 422) return 'reject-all';
  return 'unexpected';
}
