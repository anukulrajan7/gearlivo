import type { ActiveMembership, MembershipLookup } from '../ports.ts';

export interface InMemoryMemberships extends MembershipLookup {
  set(userId: string, membership: ActiveMembership): void;
  clear(userId: string): void;
}

export function createInMemoryMemberships(): InMemoryMemberships {
  const byUser = new Map<string, ActiveMembership>();
  return {
    set: (userId, membership) => {
      byUser.set(userId, membership);
    },
    clear: (userId) => {
      byUser.delete(userId);
    },
    findActiveMembership: ({ userId }) => Promise.resolve(byUser.get(userId)),
  };
}
