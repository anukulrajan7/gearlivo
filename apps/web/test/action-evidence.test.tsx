import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { actionId, actionRow, lineOne, lineRow, lineTwo, seedActions } from './actions-seed.ts';
import { seedCatalog } from './catalog-seed.ts';
import { createWorld, expectNoMissingKeys, stubOnline } from './harness.tsx';
import type { World, WorldOptions } from './harness.tsx';

afterEach(() => {
  vi.unstubAllGlobals();
  stubOnline(true);
  expectNoMissingKeys();
});

function sent(world: World): { type: string; payload: Record<string, unknown> }[] {
  return world.requests.filter((request) => request.path === '/v1/commands/batch').flatMap((request) => (request.body as { commands: { type: string; payload: Record<string, unknown> }[] }).commands);
}

async function open(options: WorldOptions = {}, extra: Record<string, unknown> = {}) {
  const world = await createWorld(options);
  seedActions(world, { detail: [actionRow(actionId, 'DELIVER', 'executing', extra)], lines: [lineRow(lineOne, 'reserved', 'GL-000001'), lineRow(lineTwo, 'reserved', 'GL-000002')] });
  seedCatalog(world);
  const put = vi.fn((_url: string, _init?: RequestInit) => Promise.resolve({ ok: true }));
  vi.stubGlobal('fetch', put);
  world.server.commandResults['evidence.createUpload'] = { evidence_id: 'x', upload: { method: 'PUT', url: 'https://store.test/put', headers: { 'content-type': 'image/png', 'if-none-match': '*' } } };
  world.open(`/actions/${actionId}`);
  await screen.findByRole('heading', { level: 1 });
  return { world, put };
}

const png = (): File => withBytes(new File([new Uint8Array([137, 80, 78, 71, 13, 10])], 'front.png', { type: 'image/png' }));

function withBytes(file: File): File {
  if (typeof file.arrayBuffer !== 'function') Object.defineProperty(file, 'arrayBuffer', { value: () => Promise.resolve(new Uint8Array([137, 80, 78, 71, 13, 10]).buffer) });
  return file;
}

describe('evidence capture on the web (SA-S08)', () => {
  it('EVD-005, EVD-009: a chosen file is hashed, sent to the signed URL, then completed; the page says it counts once checked', async () => {
    const user = userEvent.setup();
    const { world, put } = await open();
    await user.upload(screen.getByLabelText('Add a photo'), png());
    await waitFor(() => {
      expect(sent(world).map((command) => command.type)).toEqual(['evidence.createUpload', 'evidence.completeUpload']);
    });
    expect(sent(world)[0]?.payload).toMatchObject({ kind: 'photo', step: 'handover', action_id: actionId, content_type: 'image/png', size_bytes: 6 });
    expect(put).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Photo sent. It counts once it has been checked.')).toBeInTheDocument();
  });

  it('SA-013: a photo for one unit carries the rental line', async () => {
    const user = userEvent.setup();
    const { world } = await open();
    await user.click(screen.getByRole('combobox', { name: /For which unit/ }));
    await user.click(await screen.findByRole('option', { name: /GL-000002/ }));
    await user.upload(screen.getByLabelText('Add a photo'), png());
    await waitFor(() => {
      expect(sent(world)).toHaveLength(2);
    });
    expect(sent(world)[0]?.payload).toMatchObject({ rental_line_id: lineTwo });
  });

  it('EVD-004: a wrong type is refused on the page and nothing is sent', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const { world } = await open();
    await user.upload(screen.getByLabelText('Add a photo'), new File(['x'], 'a.gif', { type: 'image/gif' }));
    expect(await screen.findByText('Use a JPEG, PNG, WebP or HEIC photo.')).toBeInTheDocument();
    expect(sent(world)).toHaveLength(0);
  });

  it('a failed store upload shows the failure and lets the user try again', async () => {
    const user = userEvent.setup();
    const { world, put } = await open();
    put.mockRejectedValueOnce(new Error('network'));
    await user.upload(screen.getByLabelText('Add a photo'), png());
    expect(await screen.findByText(/could not|failed|try again/i)).toBeInTheDocument();
    expect(sent(world).map((command) => command.type)).toEqual(['evidence.createUpload']);
    expect(screen.getByRole('button', { name: 'Add a photo' })).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('EVD-016: only stored photos are counted, the uploading one shows its own badge', async () => {
    const world = await createWorld();
    seedActions(world, {
      detail: [actionRow(actionId, 'DELIVER', 'executing')],
      lines: [lineRow(lineOne, 'reserved', 'GL-000001')],
      evidence: [
        { id: 'e1', kind: 'photo', step: 'handover', status: 'stored', checklist_item: null, rental_line_id: lineOne, asset_id: null, captured_at: '2026-12-17T09:00:00.000Z' },
        { id: 'e2', kind: 'photo', step: 'handover', status: 'uploading', checklist_item: null, rental_line_id: lineOne, asset_id: null, captured_at: '2026-12-17T09:01:00.000Z' },
      ],
    });
    seedCatalog(world);
    world.open(`/actions/${actionId}`);
    expect(await screen.findByText('1 of 1 photos stored')).toBeInTheDocument();
    expect(screen.getByText('Uploading')).toBeInTheDocument();
  });

  it('SA-S08: uploads are online-only: offline the button is disabled with its reason', async () => {
    const { world } = await open({ connected: false });
    expect(screen.getByRole('button', { name: 'Add a photo' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText('Needs connection')).toBeInTheDocument();
    expect(sent(world)).toHaveLength(0);
  });

  it('SA-S08: a warehouse member who is not the assignee sees the photos but no upload control', async () => {
    await open({ role: 'warehouse' }, { assignee_id: 'someone-else' });
    expect(screen.queryByLabelText('Add a photo')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add a photo' })).toBeNull();
  });
});
