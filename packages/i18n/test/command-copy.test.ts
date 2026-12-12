import { describe, expect, it } from 'vitest';
import { readAllCatalogues } from '../src/catalogue-files.ts';
import { readLocaleMeta } from '../src/catalogue-files.ts';

const en = readAllCatalogues()['en-IN'] ?? {};
const statusEntries = Object.entries(en).filter(([key]) => key.startsWith('cmd.status.') || key.startsWith('common.state.command.'));

describe('command status copy', () => {
  it('DST-100: the only queued label is "Saved on this phone" and the only rejected label is "Not accepted: {reason}"', () => {
    expect(en['cmd.status.queued']).toBe('Saved on this phone');
    expect(en['common.state.command.queued']).toBe('Saved on this phone');
    expect(en['cmd.status.rejected']).toBe('Not accepted: {reason}');
    expect(en['common.state.command.rejected']).toBe('Not accepted: {reason}');
  });

  it('DST-100: the old wordings appear in no command-status copy', () => {
    expect(statusEntries.length).toBeGreaterThanOrEqual(8);
    for (const [key, text] of statusEntries) {
      for (const banned of ['Queued: saved on this device', 'Queued', 'Rejected', 'Unsynced']) {
        expect(text, key).not.toContain(banned);
      }
    }
  });

  it('SHL-059: the hi-IN catalogue is marked draft', () => {
    expect(readLocaleMeta('hi-IN')).toMatchObject({ status: 'draft' });
  });
});
