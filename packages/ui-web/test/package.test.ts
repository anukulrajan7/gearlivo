import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as entry from '../src/index.ts';

const root = join(import.meta.dirname, '..', 'src');

function files(dir: string, match: RegExp): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? files(full, match) : match.test(name) ? [full] : [];
  });
}

const composites = [
  'StateBadge',
  'StatusChip',
  'OfflineBanner',
  'StaleLabel',
  'EmptyState',
  'ErrorState',
  'LoadingSkeleton',
  'DisabledReason',
  'ConfirmDangerous',
  'RecordHeader',
  'DetailLayout',
  'PrimaryActionBar',
  'DataTable',
  'ActionTimeline',
  'MoneyAmount',
  'OrgDate',
  'OtpInput',
  'AccessoryChecklist',
  'ActionCard',
  'ActionStepList',
  'AvailabilityCalendar',
  'ContractDownloadButton',
  'DateRangePicker',
  'DepositBalanceCard',
  'DiscrepancyList',
  'DueList',
  'EvidenceGrid',
  'InspectionChecklist',
  'ProposalCard',
  'RentalHeader',
  'RentalLineTable',
  'ReservationConflictPanel',
  'ScanInput',
  'SignaturePad',
  'TermsAcceptance',
] as const;

interface Manifest {
  composite: string;
  platforms: string[];
  slots: string[];
  variants: Record<string, string[]>;
}

function manifests(): Manifest[] {
  return files(join(root, 'composites'), /^slots\.json$/).map((f) => JSON.parse(readFileSync(f, 'utf8')) as Manifest);
}

describe('slot manifests', () => {
  it('DST-090: every composite has one slots.json whose slots are exactly the compound parts it exports', () => {
    const found = manifests();
    expect(found.map((m) => m.composite).sort()).toEqual([...composites].sort());
    for (const manifest of found) {
      const component = (entry as unknown as Record<string, Record<string, unknown>>)[manifest.composite];
      expect(component, manifest.composite).toBeDefined();
      const parts = Object.keys(component ?? {}).filter((k) => /^[A-Z]/.test(k));
      expect(parts.sort(), manifest.composite).toEqual([...manifest.slots].sort());
      expect(manifest.platforms).toContain('web');
    }
  });

  it('DST-090: PrimaryActionBar.Status and RecordHeader.Breadcrumb are in the manifests', () => {
    const by = new Map(manifests().map((m) => [m.composite, m]));
    expect(by.get('PrimaryActionBar')?.slots).toContain('Status');
    expect(by.get('RecordHeader')?.slots).toEqual(expect.arrayContaining(['Breadcrumb', 'Proof', 'Presence']));
    expect(by.get('ActionTimeline')?.slots.filter((s) => /input|composer|reply/i.test(s))).toEqual([]);
  });
});

describe('source scans', () => {
  const sources = files(root, /\.tsx?$/).map((f) => ({ f, text: readFileSync(f, 'utf8') }));

  it('DST-055: only lucide icons are imported', () => {
    const banned = /from '(react-icons|@heroicons|@radix-ui\/react-icons|@tabler|@fortawesome|@phosphor-icons|react-feather)/;
    expect(sources.filter((s) => banned.test(s.text)).map((s) => s.f)).toEqual([]);
  });

  it('DST-025: the DataTable code never sorts or filters rows in JavaScript', () => {
    const table = sources.filter((s) => s.f.includes('/data-table/'));
    expect(table.length).toBeGreaterThan(0);
    expect(table.filter((s) => /\.(sort|toSorted|filter)\(/.test(s.text)).map((s) => s.f)).toEqual([]);
  });

  it('DST-060: no source file imports sdk, db or domain, or calls fetch', () => {
    const banned = /from '@gearlivo\/(sdk|db|domain)|(?<![.\w])fetch\(|XMLHttpRequest|WebSocket/;
    expect(sources.filter((s) => banned.test(s.text)).map((s) => s.f)).toEqual([]);
  });

  it('DST-085: no blur or backdrop filter anywhere in the sources', () => {
    expect(sources.filter((s) => /backdrop-|\bblur(-|\()/.test(s.text)).map((s) => s.f)).toEqual([]);
  });
});
