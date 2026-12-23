// The notice catalogue (notifications Appendix A and A.2). NTF-003: a type that is not here cannot be enqueued, and only a code change adds one.
import type { SendByRule } from '@gearlivo/domain';
import { z } from 'zod';

const after = (minutes: number): SendByRule => ({ kind: 'after', minutes });
const oneHour = after(60);
const oneDay = after(24 * 60);
const sevenDays = after(7 * 24 * 60);

export const orgNoticeTypes = [
  'rental_reserved',
  'handover_acknowledged',
  'line_returned',
  'return_due_soon',
  'return_overdue',
  'action_status_changed',
  'otp',
  'contact_changed',
  'member_invite',
  'link_issued',
] as const;
export type OrgNoticeType = (typeof orgNoticeTypes)[number];

export interface OrgNoticeSpec {
  readonly scope: 'org';
  readonly optOut: boolean;
  readonly sendBy: SendByRule;
}

const optional = (sendBy: SendByRule): OrgNoticeSpec => ({ scope: 'org', optOut: true, sendBy });
const essential = (sendBy: SendByRule): OrgNoticeSpec => ({ scope: 'org', optOut: false, sendBy });

export const orgNoticeCatalogue: Readonly<Record<OrgNoticeType, OrgNoticeSpec>> = {
  rental_reserved: optional(sevenDays),
  handover_acknowledged: optional(sevenDays),
  line_returned: optional(sevenDays),
  return_due_soon: optional({ kind: 'end_of_due_day' }),
  return_overdue: optional(oneDay),
  action_status_changed: optional(sevenDays),
  otp: essential(after(10)),
  contact_changed: essential(sevenDays),
  member_invite: essential(oneDay),
  link_issued: essential({ kind: 'until_link_expiry' }),
};

// NTF-033, CUR-028
export const optOutNoticeTypes = [
  'rental_reserved',
  'handover_acknowledged',
  'line_returned',
  'return_due_soon',
  'return_overdue',
  'action_status_changed',
] as const;
export const neverOptOutNoticeTypes = ['otp', 'contact_changed', 'member_invite', 'link_issued'] as const;

// NTF-057: the other org types keep their outbox record and plan no send until v1.x.
export const orgNoticeTypesSentInV1: readonly OrgNoticeType[] = ['otp', 'member_invite', 'link_issued', 'rental_reserved', 'return_due_soon', 'return_overdue', 'contact_changed'];

// NTF-011: the enabled set at launch.
export const enabledNoticeLocales = ['en-IN', 'hi-IN'] as const;

export type NoticeRecipientKind =
  | 'org_owners'
  | 'settings_managers'
  | 'affected_users'
  | 'self'
  | 'owner_snapshot'
  | 'requester'
  | 'request_handler'
  | 'kit_buyer';

export interface PlatformNoticeSpec {
  readonly scope: 'platform';
  /** Requirement IDs of the owning spec. */
  readonly owner: string;
  readonly recipientKinds: readonly NoticeRecipientKind[];
  /** NTF-053: `platform` is the table only platform_ops reads; `org_or_platform` depends on whether the subject has an organization. */
  readonly storage: 'org' | 'platform' | 'org_or_platform';
  readonly sendBy: SendByRule;
  /** Absent where the owning spec has not listed the fields yet. */
  readonly fields?: readonly string[];
  /** Handled as NTF-020 says. */
  readonly secretFields?: readonly string[];
}

const platform = (
  owner: string,
  recipientKinds: readonly NoticeRecipientKind[],
  storage: PlatformNoticeSpec['storage'],
  sendBy: SendByRule,
  fields?: readonly string[],
): PlatformNoticeSpec => ({ scope: 'platform', owner, recipientKinds, storage, sendBy, ...(fields === undefined ? {} : { fields }) });

const owners = ['org_owners'] as const;
const managers = ['settings_managers'] as const;
const usageFields = ['limit_key', 'used', 'limit'] as const;
const platformNoticeFields = ['area', 'cause', 'started_at', 'ends_at', 'status_url'] as const;

export const platformNoticeCatalogue = {
  trial_ending: platform('SUB-043', owners, 'org', oneDay, ['org_name', 'days_left', 'end_date']),
  trial_ended: platform('SUB-043', owners, 'org', oneDay, ['org_name', 'what_still_works', 'end_date']),
  plan_invoice_issued: platform('SUB-043', owners, 'org', sevenDays, ['document_number', 'total', 'due_date', 'how_to_pay_reference']),
  payment_received: platform('SUB-043', owners, 'org', sevenDays, ['amount', 'period_dates', 'plan_name']),
  payment_failed: platform('SUB-034 SUB-043', owners, 'org', oneDay, ['reason', 'invoice_number', 'grace_end_date']),
  plan_limit_near: platform('SUB-043', owners, 'org', sevenDays, usageFields),
  plan_limit_reached: platform('SUB-043', owners, 'org', oneDay, usageFields),
  plan_changed: platform('SUB-043', owners, 'org', sevenDays, ['change_kind', 'plan_name', 'effective_date']),
  legal_update: platform('LGL-005', ['affected_users', 'org_owners'], 'org_or_platform', sevenDays),
  privacy_request_received: platform('LGL-014', ['requester'], 'org_or_platform', oneDay, ['reference', 'request_type', 'due_date', 'handler']),
  privacy_request_new: platform('LGL-014', ['request_handler'], 'org_or_platform', oneDay, ['request_type', 'reference']),
  privacy_request_outcome: platform('LGL-015', ['requester'], 'org_or_platform', sevenDays, ['outcome', 'decline_reason']),
  account_deletion_scheduled: platform('LGL-029', ['self'], 'platform', oneHour),
  account_deleted: platform('LGL-032', ['self'], 'platform', oneHour),
  org_closed: platform('LGL-036', ['owner_snapshot'], 'org', oneDay),
  org_deletion_warning: platform('LGL-036', ['owner_snapshot'], 'org', oneDay),
  org_deleted: platform('LGL-036', ['owner_snapshot'], 'platform', oneDay),
  breach_notice: platform('LGL-026 LGL-027', owners, 'org', oneDay, ['kind', 'time_window', 'data_categories', 'record_counts', 'measures_taken', 'contact']),
  support_session_opened: platform('ADM-026', owners, 'org', oneHour, []),
  support_session_summary: platform('ADM-026', owners, 'org', oneDay, ['reads', 'writes', 'log_url']),
  org_suspended: platform('ADM-013', owners, 'org', oneHour, ['reason', 'support_contact']),
  org_unsuspended: platform('ADM-013', owners, 'org', oneHour, ['reason', 'support_contact']),
  platform_incident: platform('OPS-027', managers, 'org', oneHour, [...platformNoticeFields, 'resolved_at', 'impact', 'window_start', 'window_end']),
  platform_maintenance: platform('OPS-027 OPS-028', managers, 'org', { kind: 'until_maintenance_start' }, platformNoticeFields),
  platform_app_update: platform('REL-022', managers, 'org', sevenDays, ['current_min', 'new_min', 'effective_date', 'store_url']),
  kit_order_status: { ...platform('MKT-032', ['kit_buyer'], 'platform', sevenDays, ['status', 'courier_name', 'tracking_number', 'claim_key']), secretFields: ['claim_key'] },
} satisfies Record<string, PlatformNoticeSpec>;
export type PlatformNoticeType = keyof typeof platformNoticeCatalogue;

export const platformNoticeTypes = Object.keys(platformNoticeCatalogue) as PlatformNoticeType[];

export const noticeTypeSchema = z.enum([...orgNoticeTypes, ...platformNoticeTypes]);
export type NoticeType = z.output<typeof noticeTypeSchema>;
