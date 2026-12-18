import type { DepositPendingAdjustments } from '@gearlivo/contracts';
import type { ActionItem } from './action.selector.ts';

export type ProposalItem =
  | { readonly kind: 'deposit_adjustment'; readonly id: string; readonly rentalId: string; readonly since: string; readonly soloEligible: boolean; readonly amountPaise: number | null }
  | { readonly kind: 'action'; readonly id: string; readonly actionType: string; readonly rentalId: string | null; readonly since: string };

// GP-077, GP-079: what waits for the viewer's approval, oldest first. Rental cancellations are not listed: no read route or synced table carries them yet.
export function selectProposals(adjustments: DepositPendingAdjustments | undefined, actions: readonly ActionItem[]): readonly ProposalItem[] {
  const deposits: ProposalItem[] = (adjustments?.items ?? []).map((item) => ({
    kind: 'deposit_adjustment',
    id: item.adjustment_id,
    rentalId: item.rental_id,
    since: item.since,
    soloEligible: item.solo_eligible,
    amountPaise: item.amount_paise ?? null,
  }));
  const proposed: ProposalItem[] = actions.map((action) => ({ kind: 'action', id: action.id, actionType: action.type, rentalId: action.rentalId, since: action.createdAt }));
  return [...deposits, ...proposed].sort((a, b) => a.since.localeCompare(b.since) || a.id.localeCompare(b.id));
}
