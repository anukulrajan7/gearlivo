import { describe, expect, it } from 'vitest';
import { assertRegistry, isPipelineKind, pathKinds } from '../src/index.ts';

describe('registry runtime checks', () => {
  it('CMD-051: assertRegistry accepts a registry where each type has exactly one known kind', () => {
    expect(() => {
      assertRegistry({ 'a.create': 'online-only', 'a.read': 'read' });
    }).not.toThrow();
  });

  it('CMD-051: assertRegistry rejects a kind outside the six defined kinds', () => {
    expect(() => {
      assertRegistry({ 'a.create': 'webhook' });
    }).toThrow(/a\.create/);
  });

  it('CMD-008: only online-only and offline-capable run through the staff command pipeline', () => {
    const accepted = pathKinds.filter((k) => isPipelineKind(k));
    expect(accepted).toEqual(['online-only', 'offline-capable']);
  });
});
