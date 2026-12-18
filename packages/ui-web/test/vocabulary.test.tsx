import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { screen } from '@testing-library/react';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  depositRejectReasons,
  discrepancyKinds,
  inspectionCheckKeys as serverCheckKeys,
  inspectionFindingTypes as serverFindingTypes,
} from '@gearlivo/contracts';
import { PREFIXES, bundledLoader } from '@gearlivo/i18n';
import type { I18n, Messages } from '@gearlivo/i18n';
import { stateMap } from '@gearlivo/tokens';
import { DiscrepancyList, InspectionChecklist, ProposalCard, discrepancyResolutions, discrepancyTypes, inspectionCheckKeys, inspectionFindingTypes, proposalRejectReasons } from '../src/index.ts';
import { loadI18n, renderUi } from './helpers.tsx';

let i18n: I18n;
beforeAll(async () => {
  i18n = await loadI18n();
});

const resolutions = ['found', 'charged_via_deposit', 'written_off', 'data_corrected'] as const;

describe('vocabularies match the server contracts', () => {
  it('GP-026: inspection check keys and finding types equal the server enums, in order', () => {
    expect([...inspectionCheckKeys]).toEqual([...serverCheckKeys]);
    expect([...inspectionFindingTypes]).toEqual([...serverFindingTypes]);
  });

  it('GP-026: every check key and finding type has a label', () => {
    for (const key of serverCheckKeys) expect(i18n.t(`gp.inspect.check.${key}`)).not.toBe(`gp.inspect.check.${key}`);
    for (const type of serverFindingTypes) expect(i18n.t(`gp.inspect.findingType.${type}`)).not.toBe(`gp.inspect.findingType.${type}`);
  });

  it('GP-026: the checklist renders one labelled group per server check', () => {
    renderUi(
      <InspectionChecklist results={{}} onResultChange={() => undefined} findings={{}} onFindingChange={() => undefined} onGradeChange={() => undefined} />,
      i18n,
    );
    expect(screen.getAllByRole('radiogroup').filter((group) => group.getAttribute('aria-label') !== null || group.getAttribute('aria-labelledby') !== null).length).toBeGreaterThanOrEqual(serverCheckKeys.length);
  });

  it('GP-023: discrepancy types and resolutions equal the server lists', () => {
    expect([...discrepancyTypes]).toEqual([...discrepancyKinds]);
    expect([...discrepancyResolutions]).toEqual([...resolutions]);
  });

  it('GP-076: ProposalCard reasons equal depositRejectReasons', () => {
    expect([...proposalRejectReasons]).toEqual([...depositRejectReasons]);
    for (const reason of depositRejectReasons) expect(i18n.t(`sa.reject.reason.${reason}`)).not.toBe(`sa.reject.reason.${reason}`);
  });
});

describe('DiscrepancyList renders every server value as a label', () => {
  it('GP-023: no discrepancy type or resolution shows a raw key', () => {
    const items = discrepancyKinds.map((type, index) => ({
      id: `d${String(index)}`,
      type,
      status: 'resolved',
      unit: `GL-00012${String(index)}`,
      ...(resolutions[index] === undefined ? {} : { resolution: resolutions[index] }),
    }));
    const { container } = renderUi(<DiscrepancyList items={items} />, i18n);
    const text = container.textContent;
    for (const value of [...discrepancyKinds, ...resolutions]) expect(text).not.toContain(value);
    for (const type of discrepancyKinds) expect(i18n.t(lookupKey('discrepancyType', type))).not.toBe(lookupKey('discrepancyType', type));
    for (const resolution of resolutions) expect(i18n.t(lookupKey('resolution', resolution))).not.toBe(lookupKey('resolution', resolution));
    expect(container.querySelectorAll('li')).toHaveLength(discrepancyKinds.length);
  });
});

describe('ProposalCard reject reasons', () => {
  it('SA-S04: all four reason keys render as options', async () => {
    const { default: userEvent } = await import('@testing-library/user-event');
    const user = userEvent.setup();
    renderUi(
      <ProposalCard title="Deduction" proposedBy="Asha" reasonCodes={depositRejectReasons} canDecide onApprove={() => undefined} onReject={() => undefined}>
        Body
      </ProposalCard>,
      i18n,
    );
    await user.click(screen.getByRole('button', { name: 'Reject' }));
    await user.click(await screen.findByRole('combobox'));
    const options = (await screen.findAllByRole('option')).map((option) => option.textContent);
    expect(options).toHaveLength(depositRejectReasons.length);
    for (const reason of depositRejectReasons) expect(options).toContain(i18n.t(`sa.reject.reason.${reason}`));
  });
});

function lookupKey(group: string, value: string): string {
  const entry = stateMap.find((candidate) => candidate.group === group && candidate.value === value);
  if (entry === undefined) throw new Error(`state-map has no ${group}.${value}`);
  return entry.copyKey;
}

async function catalogue(): Promise<Messages> {
  const all: Messages = {};
  for (const prefix of PREFIXES) Object.assign(all, await bundledLoader('en-IN', prefix));
  return all;
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? sourceFiles(full) : name.endsWith('.tsx') && !name.includes('.test.') ? [full] : [];
  });
}

describe('copy coverage', () => {
  it('STD-WEB-12: every literal t() key in the composites exists in en-IN', async () => {
    const messages = await catalogue();
    const missing: string[] = [];
    for (const file of sourceFiles(join(import.meta.dirname, '..', 'src', 'composites'))) {
      const text = readFileSync(file, 'utf8');
      for (const match of text.matchAll(/\bt\(\s*'([a-z][A-Za-z0-9_.]*)'/g)) {
        const key = match[1];
        if (key !== undefined && !(key in messages)) missing.push(`${file}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('STD-WEB-12: every state-map entry has its common.state copy and the label matches', async () => {
    const messages = await catalogue();
    expect(stateMap.filter((entry) => messages[entry.copyKey] === undefined).map((entry) => entry.copyKey)).toEqual([]);
    expect(stateMap.filter((entry) => messages[entry.copyKey] !== entry.label).map((entry) => entry.copyKey)).toEqual([]);
  });

  it('STD-WEB-12: dynamic key families resolve for every value', async () => {
    const messages = await catalogue();
    const keys = [
      ...inspectionCheckKeys.map((key) => `gp.inspect.check.${key}`),
      ...inspectionFindingTypes.map((type) => `gp.inspect.findingType.${type}`),
      ...['pending', 'passed', 'failed'].map((outcome) => `gp.inspect.outcome.${outcome}`),
      ...proposalRejectReasons.map((reason) => `sa.reject.reason.${reason}`),
      ...['A', 'B', 'C', 'D'].map((grade) => `common.state.grade.${grade}`),
    ];
    expect(keys.filter((key) => messages[key] === undefined)).toEqual([]);
  });
});
