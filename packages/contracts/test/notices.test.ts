import { describe, expect, it } from 'vitest';
import {
  customerCreateSchema,
  enabledNoticeLocales,
  neverOptOutNoticeTypes,
  noticeTypeSchema,
  optOutNoticeTypes,
  orgNoticeCatalogue,
  orgNoticeTypes,
  orgNoticeTypesSentInV1,
  platformNoticeCatalogue,
  recipientUpdateSchema,
} from '../src/index.ts';

const day = 24 * 60;

describe('NTF-003 NTT-066: the code-defined catalogue', () => {
  it('NTF-051 NTT-066 NTF-052: every Appendix A.2 type with owner, recipient kind, storage and send-by', () => {
    const rows = Object.entries(platformNoticeCatalogue).map(([type, spec]) => [type, spec.owner, spec.recipientKinds.join('+'), spec.storage, spec.sendBy.kind === 'after' ? spec.sendBy.minutes : spec.sendBy.kind]);
    expect(rows).toEqual([
      ['trial_ending', 'SUB-043', 'org_owners', 'org', day],
      ['trial_ended', 'SUB-043', 'org_owners', 'org', day],
      ['plan_invoice_issued', 'SUB-043', 'org_owners', 'org', 7 * day],
      ['payment_received', 'SUB-043', 'org_owners', 'org', 7 * day],
      ['payment_failed', 'SUB-034 SUB-043', 'org_owners', 'org', day],
      ['plan_limit_near', 'SUB-043', 'org_owners', 'org', 7 * day],
      ['plan_limit_reached', 'SUB-043', 'org_owners', 'org', day],
      ['plan_changed', 'SUB-043', 'org_owners', 'org', 7 * day],
      ['legal_update', 'LGL-005', 'affected_users+org_owners', 'org_or_platform', 7 * day],
      ['privacy_request_received', 'LGL-014', 'requester', 'org_or_platform', day],
      ['privacy_request_new', 'LGL-014', 'request_handler', 'org_or_platform', day],
      ['privacy_request_outcome', 'LGL-015', 'requester', 'org_or_platform', 7 * day],
      ['account_deletion_scheduled', 'LGL-029', 'self', 'platform', 60],
      ['account_deleted', 'LGL-032', 'self', 'platform', 60],
      ['org_closed', 'LGL-036', 'owner_snapshot', 'org', day],
      ['org_deletion_warning', 'LGL-036', 'owner_snapshot', 'org', day],
      ['org_deleted', 'LGL-036', 'owner_snapshot', 'platform', day],
      ['breach_notice', 'LGL-026 LGL-027', 'org_owners', 'org', day],
      ['support_session_opened', 'ADM-026', 'org_owners', 'org', 60],
      ['support_session_summary', 'ADM-026', 'org_owners', 'org', day],
      ['org_suspended', 'ADM-013', 'org_owners', 'org', 60],
      ['org_unsuspended', 'ADM-013', 'org_owners', 'org', 60],
      ['platform_incident', 'OPS-027', 'settings_managers', 'org', 60],
      ['platform_maintenance', 'OPS-027 OPS-028', 'settings_managers', 'org', 'until_maintenance_start'],
      ['platform_app_update', 'REL-022', 'settings_managers', 'org', 7 * day],
      ['kit_order_status', 'MKT-032', 'kit_buyer', 'platform', 7 * day],
    ]);
  });

  it('NTF-051 NTT-066: typed fields are the ones the owning specs state; no maintenance_planned', () => {
    expect(platformNoticeCatalogue.trial_ending.fields).toEqual(['org_name', 'days_left', 'end_date']);
    expect(platformNoticeCatalogue.platform_app_update.fields).toEqual(['current_min', 'new_min', 'effective_date', 'store_url']);
    expect(platformNoticeCatalogue.kit_order_status.secretFields).toEqual(['claim_key']);
    expect(Object.keys(platformNoticeCatalogue)).not.toContain('maintenance_planned');
    expect(new Set(Object.values(platformNoticeCatalogue).map((spec) => spec.scope))).toEqual(new Set(['platform']));
  });

  it('NTF-003 NTT-066: each Appendix A type has scope org, its opt-out and its send-by', () => {
    const rows = orgNoticeTypes.map((type) => {
      const spec = orgNoticeCatalogue[type];
      return [type, spec.scope, spec.optOut, spec.sendBy.kind === 'after' ? spec.sendBy.minutes : spec.sendBy.kind];
    });
    expect(rows).toEqual([
      ['rental_reserved', 'org', true, 7 * day],
      ['handover_acknowledged', 'org', true, 7 * day],
      ['line_returned', 'org', true, 7 * day],
      ['return_due_soon', 'org', true, 'end_of_due_day'],
      ['return_overdue', 'org', true, day],
      ['action_status_changed', 'org', true, 7 * day],
      ['otp', 'org', false, 10],
      ['contact_changed', 'org', false, 7 * day],
      ['member_invite', 'org', false, day],
      ['link_issued', 'org', false, 'until_link_expiry'],
    ]);
  });
});

describe('NTF-003: only registered notice types', () => {
  it('NTF-003 NTT-003: an unknown type is refused at the enqueue boundary', () => {
    for (const type of ['rental_reserved', 'kit_order_status']) expect(noticeTypeSchema.safeParse(type).success).toBe(true);
    for (const type of ['maintenance_planned', 'marketing_update', 'reservation_confirmed', '']) expect(noticeTypeSchema.safeParse(type).success).toBe(false);
  });
});

describe('NTF-057: v1 sends', () => {
  it('NTF-057: the six launch emails and contact_changed, nothing else', () => {
    expect([...orgNoticeTypesSentInV1].sort()).toEqual(['contact_changed', 'link_issued', 'member_invite', 'otp', 'rental_reserved', 'return_due_soon', 'return_overdue']);
  });
});

describe('NTF-011: enabled notice locales', () => {
  it('NTF-011: en-IN and hi-IN at launch', () => {
    expect(enabledNoticeLocales).toEqual(['en-IN', 'hi-IN']);
  });
});

describe('NTF-033: opt-out', () => {
  it('NTF-033: the opt-out types are exactly the catalogue types that allow it', () => {
    expect(optOutNoticeTypes).toEqual(orgNoticeTypes.filter((type) => orgNoticeCatalogue[type].optOut));
    expect([...neverOptOutNoticeTypes].sort()).toEqual(orgNoticeTypes.filter((type) => !orgNoticeCatalogue[type].optOut).sort());
  });

  it('NTF-033: none of otp, contact_changed, member_invite, link_issued can be saved as opted out', () => {
    for (const type of ['otp', 'contact_changed', 'member_invite', 'link_issued']) {
      const preferences = { opted_out_notice_types: [type] };
      expect(customerCreateSchema.safeParse({ legal_name: 'P Co', billing_contact: { name: 'a', email: 'p@x.test' }, preferences }).success).toBe(false);
      expect(recipientUpdateSchema.safeParse({ recipient_id: '00000000-0000-4000-8000-000000000001', expected_version: 1, preferences }).success).toBe(false);
    }
  });
});
