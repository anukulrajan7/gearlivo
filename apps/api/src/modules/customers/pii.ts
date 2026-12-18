// CUR-035, CUR-016: the payload copy kept in command_log carries no personal value and never the verification code.
const redactedKeys = new Set(['email', 'phone', 'name', 'legal_name', 'employee_id', 'lines', 'code']);

export const redactedMark = '[redacted]';

function redactValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactValue);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, redactedKeys.has(key) && inner !== null && inner !== undefined ? redactedMark : redactValue(inner)]));
  }
  return value;
}

export function redactCustomerPayload(payload: unknown): unknown {
  return redactValue(payload);
}
