export interface Manifest {
  composite: string;
  platforms: readonly string[];
  slots: readonly string[];
  variants: Readonly<Record<string, readonly string[]>>;
}

export interface VariantDifference {
  composite: string;
  axis: string;
  webOnly?: readonly string[];
  nativeOnly?: readonly string[];
  reason: string;
}

export interface Allowlist {
  webOnly: Readonly<Record<string, string>>;
  nativeOnly: Readonly<Record<string, string>>;
  variantDifferences: readonly VariantDifference[];
}

// DST-090: these parts exist on every platform that has the composite.
export const REQUIRED_SLOTS: Readonly<Record<string, readonly string[]>> = {
  PrimaryActionBar: ['Status'],
  RecordHeader: ['Proof', 'Presence', 'Breadcrumb'],
};

const sorted = (values: readonly string[]): string[] => [...values].sort();

function diff(left: readonly string[], right: readonly string[]): string[] {
  const other = new Set(right);
  return sorted(left.filter((value) => !other.has(value)));
}

export function compareManifests(web: readonly Manifest[], native: readonly Manifest[], allow: Allowlist): string[] {
  const failures: string[] = [];
  const webByName = new Map(web.map((manifest) => [manifest.composite, manifest]));
  const nativeByName = new Map(native.map((manifest) => [manifest.composite, manifest]));
  const used = new Set<VariantDifference>();

  for (const name of sorted([...webByName.keys()])) {
    if (!nativeByName.has(name) && !(name in allow.webOnly)) failures.push(`${name}: exists in ui-web only and is not in allowlist.webOnly`);
  }
  for (const name of sorted([...nativeByName.keys()])) {
    if (!webByName.has(name) && !(name in allow.nativeOnly)) failures.push(`${name}: exists in ui-native only and is not in allowlist.nativeOnly`);
  }
  for (const name of Object.keys(allow.webOnly)) {
    if (!webByName.has(name)) failures.push(`${name}: allowlist.webOnly is stale (not in ui-web)`);
    else if (nativeByName.has(name)) failures.push(`${name}: allowlist.webOnly is stale (ui-native now has it)`);
  }
  for (const name of Object.keys(allow.nativeOnly)) {
    if (!nativeByName.has(name)) failures.push(`${name}: allowlist.nativeOnly is stale (not in ui-native)`);
    else if (webByName.has(name)) failures.push(`${name}: allowlist.nativeOnly is stale (ui-web now has it)`);
  }

  for (const [name, left] of webByName) {
    const right = nativeByName.get(name);
    if (right === undefined) continue;
    for (const slot of diff(left.slots, right.slots)) failures.push(`${name}: slot ${slot} is in ui-web but not in ui-native`);
    for (const slot of diff(right.slots, left.slots)) failures.push(`${name}: slot ${slot} is in ui-native but not in ui-web`);
    for (const slot of REQUIRED_SLOTS[name] ?? []) {
      if (!left.slots.includes(slot)) failures.push(`${name}: DST-090 requires slot ${slot} on ui-web`);
      if (!right.slots.includes(slot)) failures.push(`${name}: DST-090 requires slot ${slot} on ui-native`);
    }
    const axes = new Set([...Object.keys(left.variants), ...Object.keys(right.variants)]);
    for (const axis of [...axes].sort()) {
      const onWeb = left.variants[axis];
      const onNative = right.variants[axis];
      if (onWeb === undefined || onNative === undefined) {
        failures.push(`${name}: variant axis ${axis} is only on ${onWeb === undefined ? 'ui-native' : 'ui-web'}`);
        continue;
      }
      const webExtra = diff(onWeb, onNative);
      const nativeExtra = diff(onNative, onWeb);
      const entry = allow.variantDifferences.find((candidate) => candidate.composite === name && candidate.axis === axis);
      if (entry !== undefined) used.add(entry);
      const allowedWeb = sorted(entry?.webOnly ?? []);
      const allowedNative = sorted(entry?.nativeOnly ?? []);
      if (webExtra.join() !== allowedWeb.join()) failures.push(`${name}.${axis}: values only in ui-web are [${webExtra.join(', ')}], allowlist says [${allowedWeb.join(', ')}]`);
      if (nativeExtra.join() !== allowedNative.join()) failures.push(`${name}.${axis}: values only in ui-native are [${nativeExtra.join(', ')}], allowlist says [${allowedNative.join(', ')}]`);
    }
  }
  for (const entry of allow.variantDifferences) {
    if (!used.has(entry)) failures.push(`${entry.composite}.${entry.axis}: allowlist.variantDifferences entry matches no shared composite and axis (stale)`);
  }
  return failures;
}
