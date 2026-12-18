import { describe, expect, it } from 'vitest';
import { approvalPolicyQuery, orgSettingsQuery, ratesSettingQuery } from '../../src/core/queries/settings.sql.ts';
import { selectApprovalAccess, selectApprovalPolicy, selectOperationsCanSetRates, selectOrgSettings, selectSettingsAccess } from '../../src/core/selectors/settings.selector.ts';

describe('rates setting', () => {
  it('WSP-064: the switch reads from the organization row; no row yet is undefined, 1 is on, 0 is off', () => {
    expect(ratesSettingQuery().sql).toContain('operations_can_set_rates FROM organization');
    expect(selectOperationsCanSetRates([])).toBeUndefined();
    expect(selectOperationsCanSetRates([{ operations_can_set_rates: 1 }])).toBe(true);
    expect(selectOperationsCanSetRates([{ operations_can_set_rates: 0 }])).toBe(false);
    expect(selectOperationsCanSetRates([{ id: 'o1' }])).toBe(false);
  });
});

describe('settings selectors', () => {
  it('WSP-S09: only the owner may open or save the settings screens; every other role and no role get none', () => {
    expect(selectSettingsAccess('owner')).toBe('manage');
    expect(selectApprovalAccess('owner')).toBe('manage');
    for (const role of ['operations', 'warehouse', 'technician', undefined] as const) {
      expect(selectSettingsAccess(role)).toBe('none');
      expect(selectApprovalAccess(role)).toBe('none');
    }
  });

  it('WSP-020: the settings row carries name, currency, timezone and the hours parsed from JSON text; a weekday with no entry is closed', () => {
    const settings = selectOrgSettings([
      { id: 'o1', name: 'Acme', currency: 'INR', timezone: 'Asia/Kolkata', working_hours: '{"mon":{"open":"09:00","close":"18:00"},"sat":{"open":"10:00","close":"14:00"}}' },
    ]);
    expect(settings).toEqual({
      name: 'Acme',
      currency: 'INR',
      timezone: 'Asia/Kolkata',
      workingHours: { mon: { open: '09:00', close: '18:00' }, sat: { open: '10:00', close: '14:00' } },
    });
    expect(settings?.workingHours.tue).toBeUndefined();
  });

  it('WSP-020: missing or malformed hours read as all days closed instead of throwing; no row reads as undefined', () => {
    expect(selectOrgSettings([{ id: 'o1', name: 'Acme', timezone: 'Asia/Kolkata', working_hours: null }])?.workingHours).toEqual({});
    expect(selectOrgSettings([{ id: 'o1', name: 'Acme', timezone: 'Asia/Kolkata', working_hours: '{not json' }])?.workingHours).toEqual({});
    expect(selectOrgSettings([{ id: 'o1', name: 'Acme', timezone: 'Asia/Kolkata', working_hours: '{"mon":{"open":"18:00","close":"09:00"}}' }])?.workingHours).toEqual({});
    expect(selectOrgSettings([])).toBeUndefined();
  });

  it('WSP-023, WSP-025: the policy row gives the version, every approval point with thresholds in paise, and who saved it', () => {
    const policy = selectApprovalPolicy([
      {
        id: 'o1:3',
        version: 3,
        points: '{"depositAdjustment":{"enabled":true,"thresholdPaise":null},"chargeFee":{"enabled":true,"thresholdPaise":50000},"extension":{"enabled":false}}',
        created_by: 'u1',
        created_by_name: 'Priya Rao',
        created_at: '2026-12-10T08:00:00.000Z',
      },
    ]);
    expect(policy?.version).toBe(3);
    expect(policy?.changedBy).toBe('Priya Rao');
    expect(policy?.points.chargeFee).toEqual({ enabled: true, thresholdPaise: 50000 });
    expect(policy?.points.extension).toEqual({ enabled: false, thresholdPaise: null });
    expect(policy?.points.replacement).toEqual({ enabled: false, thresholdPaise: null });
    expect(Object.keys(policy?.points ?? {})).toEqual(['depositAdjustment', 'chargeFee', 'cancellationAfterReservation', 'replacement', 'extension', 'vendorCostOverEstimate']);
  });

  it('WSP-023: deposit adjustment reads as on whatever the stored JSON says', () => {
    const policy = selectApprovalPolicy([{ id: 'o1:1', version: 1, points: '{"depositAdjustment":{"enabled":false}}', created_by: 'u1', created_at: '2026-12-10T08:00:00.000Z' }]);
    expect(policy?.points.depositAdjustment.enabled).toBe(true);
    expect(policy?.changedBy).toBeNull();
  });

  it('WSP-054: no approval history is synced yet, so the self-approved count is 0', () => {
    expect(selectApprovalPolicy([{ id: 'o1:1', version: 1, points: '{}', created_by: 'u1', created_at: '2026-12-10T08:00:00.000Z' }])?.selfApprovedThisMonth).toBe(0);
  });

  it('WSP-025: the current policy is the highest version, read in SQL', () => {
    expect(approvalPolicyQuery().sql).toContain('ORDER BY p.version DESC LIMIT 1');
    expect(orgSettingsQuery().sql).toContain('LEFT JOIN org_settings');
  });
});
