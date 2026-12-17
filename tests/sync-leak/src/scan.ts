import { orgB, markers, inviteEmailFor, inviteHashFor } from './fixtures.ts';
import type { Device } from './device.ts';
import { syncedTables } from './device.ts';

export const orgBStrings = [
  markers.orgB.serial,
  markers.orgB.model,
  markers.orgB.email,
  orgB,
  String(markers.orgB.costPaise),
  String(markers.orgB.costPaise + 1),
  inviteEmailFor('orgb'),
  inviteHashFor('orgb'),
  inviteEmailFor('orgb', 'expired'),
  inviteHashFor('orgb', 'expired'),
];

export function inviteSecrets(name: string): string[] {
  return [inviteHashFor(name), inviteHashFor(name, 'revoked'), inviteHashFor(name, 'accepted'), inviteHashFor(name, 'expired'), 'token_hash'];
}

export function inviteNonPending(name: string): string[] {
  return [inviteEmailFor(name, 'revoked'), inviteEmailFor(name, 'accepted')];
}

export const orgACostStrings = [String(markers.orgA.costPaise), String(markers.orgA.costPaise + 1)];

export function findStrings(bytes: Buffer, needles: string[]): string[] {
  return needles.filter((needle) => bytes.includes(Buffer.from(needle, 'utf8')));
}

export async function foreignOrgRows(device: Device, ownOrg: string): Promise<string[]> {
  const found: string[] = [];
  for (const table of syncedTables) {
    for (const row of await device.rows(table)) {
      if (row['org_id'] !== ownOrg) found.push(`${table}:${String(row['id'])}`);
    }
  }
  return found;
}
