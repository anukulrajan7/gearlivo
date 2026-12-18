// CUR-035, CUR-034, CUR-016: the payload copy kept in command_log is an allow-list. A key not named here for the command is dropped, so a new
// personal field can never reach the log by being forgotten. Only ids, versions and enum values stay.
const keptKeys: Readonly<Record<string, readonly string[]>> = {
  'customer.create': [],
  'customer.update': ['customer_id', 'expected_version', 'retire_address_ids'],
  'recipient.create': ['customer_id', 'delivery_address_id'],
  'recipient.update': ['recipient_id', 'expected_version', 'delivery_address_id', 'status'],
  'recipient.deactivate': ['recipient_id', 'expected_version'],
  'contact.change.propose': ['owner_kind', 'owner_id'],
  'contact.verify': ['owner_kind', 'owner_id', 'channel'],
  'contact.resendVerification': ['owner_kind', 'owner_id'],
};

export function keptPayloadKeys(commandType: string): readonly string[] {
  return keptKeys[commandType] ?? [];
}

export function redactCustomerPayload(commandType: string): (payload: unknown) => unknown {
  const kept = new Set(keptPayloadKeys(commandType));
  return (payload) => {
    if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) return {};
    return Object.fromEntries(Object.entries(payload).filter(([key]) => kept.has(key)));
  };
}
