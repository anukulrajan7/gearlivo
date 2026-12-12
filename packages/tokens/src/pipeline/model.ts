export type Mode = 'light' | 'dark';
export type Platform = 'web' | 'native';

export const modes: readonly Mode[] = ['light', 'dark'];

export type TokenTree = Record<string, unknown>;

export interface RawLeaf {
  path: string;
  value: unknown;
  type: string | undefined;
  alpha: number | undefined;
  name: string | undefined;
}

export type Model = Map<string, RawLeaf>;

export class TokenBuildError extends Error {
  readonly problems: readonly string[];

  constructor(problems: readonly string[]) {
    super(`Token build failed:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    this.name = 'TokenBuildError';
    this.problems = problems;
  }
}

export function isRecord(value: unknown): value is TokenTree {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isLeaf(node: TokenTree): boolean {
  return '$value' in node;
}

function readAlpha(node: TokenTree): number | undefined {
  const extensions = node['$extensions'];
  if (!isRecord(extensions)) return undefined;
  const gearlivo = extensions['gearlivo'];
  if (!isRecord(gearlivo)) return undefined;
  const alpha = gearlivo['alpha'];
  return typeof alpha === 'number' ? alpha : undefined;
}

function readName(node: TokenTree): string | undefined {
  const extensions = node['$extensions'];
  if (!isRecord(extensions)) return undefined;
  const gearlivo = extensions['gearlivo'];
  if (!isRecord(gearlivo)) return undefined;
  const name = gearlivo['name'];
  return typeof name === 'string' ? name : undefined;
}

export function flatten(tree: TokenTree, prefix: readonly string[] = [], inheritedType?: string): RawLeaf[] {
  const out: RawLeaf[] = [];
  const ownType = typeof tree['$type'] === 'string' ? tree['$type'] : inheritedType;
  for (const [key, child] of Object.entries(tree)) {
    if (key.startsWith('$') || !isRecord(child)) continue;
    const path = [...prefix, key];
    if (isLeaf(child)) {
      const type = typeof child['$type'] === 'string' ? child['$type'] : ownType;
      out.push({ path: path.join('.'), value: child['$value'], type, alpha: readAlpha(child), name: readName(child) });
    } else {
      out.push(...flatten(child, path, ownType));
    }
  }
  return out;
}

export function toModel(leaves: readonly RawLeaf[]): Model {
  return new Map(leaves.map((leaf) => [leaf.path, leaf]));
}

export function referencesIn(value: unknown): string[] {
  if (typeof value === 'string') {
    return [...value.matchAll(/\{([^{}]+)\}/g)].flatMap((m) => (m[1] === undefined ? [] : [m[1]]));
  }
  if (Array.isArray(value)) return value.flatMap(referencesIn);
  if (isRecord(value)) return Object.values(value).flatMap(referencesIn);
  return [];
}

const platformSegments = new Set(['web', 'mobile']);
const responsiveSegments = new Set(['md', 'lg', 'xl']);

export interface TokenName {
  name: string;
  platform: 'web' | 'mobile' | 'both';
  minWidth: 'md' | 'lg' | 'xl' | undefined;
  themed: boolean;
}

export function describeToken(leaf: RawLeaf): TokenName | undefined {
  const parts = leaf.path.split('.');
  const [root] = parts;
  const rest = parts.slice(1);
  if (root === 'color') {
    return { name: leaf.name ?? rest.join('-'), platform: 'both', minWidth: undefined, themed: true };
  }
  if (root === 'elevation') {
    return { name: `elev-${rest.join('-')}-shadow`, platform: 'both', minWidth: undefined, themed: true };
  }
  const last = parts[parts.length - 1] ?? '';
  let platform: TokenName['platform'] = 'both';
  let minWidth: TokenName['minWidth'];
  let nameParts = parts;
  if (root === 'layout' && parts.length === 3 && (platformSegments.has(last) || responsiveSegments.has(last))) {
    nameParts = parts.slice(1, -1);
    if (platformSegments.has(last)) platform = last as 'web' | 'mobile';
    else {
      platform = 'web';
      minWidth = last as 'md' | 'lg' | 'xl';
    }
  } else if (root === 'type') {
    const [, role, a, b] = parts;
    if (role === undefined || a === undefined) return undefined;
    if (a === 'web' || a === 'mobile') {
      platform = a;
      nameParts = ['text', role, b ?? ''];
    } else {
      nameParts = ['text', role, a];
    }
  } else if (root === 'layout') {
    nameParts = parts.slice(1);
  } else if (root === 'size' && rest[0] === 'control') {
    nameParts = rest.slice(1).length === 1 ? ['control', ...rest.slice(1)] : parts;
  }
  return { name: nameParts.join('-'), platform, minWidth, themed: false };
}

export function hexToRgb(hex: string): [number, number, number] {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) throw new Error(`Not a 6-digit hex colour: ${hex}`);
  return [parseInt(m[1] ?? '0', 16), parseInt(m[2] ?? '0', 16), parseInt(m[3] ?? '0', 16)];
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export function hexToHslChannels(hex: string): string {
  const [r8, g8, b8] = hexToRgb(hex);
  const r = r8 / 255;
  const g = g8 / 255;
  const b = b8 / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  let s = 0;
  if (d !== 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const round = (n: number) => Number(n.toFixed(1)).toString();
  return `${round(h)} ${round(s * 100)}% ${round(l * 100)}%`;
}
