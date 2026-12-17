export type BannerKind = 'update-required' | 'reauth' | 'offline' | 'held';

export interface BannerInput {
  readonly updateRequired: boolean;
  readonly reauth: boolean;
  readonly offline: boolean;
  readonly held: number;
}

export interface Banner {
  readonly kind: BannerKind;
  readonly labelKey: string;
  // Only the held banner has a parameter: `{count}` of held commands (SHL-028).
  readonly labelParams?: { readonly count: number };
}

const banners: Record<Exclude<BannerKind, 'held'>, Banner> = {
  'update-required': { kind: 'update-required', labelKey: 'shl.update.title' },
  reauth: { kind: 'reauth', labelKey: 'shl.reauth.title' },
  offline: { kind: 'offline', labelKey: 'common.offline.banner' },
};

// SHL-025: one global banner slot, never stacked. the update message, then re-auth, then offline, then held commands.
export function selectBanner(input: BannerInput): Banner | undefined {
  if (input.updateRequired) return banners['update-required'];
  if (input.reauth) return banners.reauth;
  if (input.offline) return banners.offline;
  if (input.held > 0) return { kind: 'held', labelKey: 'shl.held.banner', labelParams: { count: input.held } };
  return undefined;
}
