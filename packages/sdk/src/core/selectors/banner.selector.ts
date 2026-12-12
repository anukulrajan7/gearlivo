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
}

const banners: Record<BannerKind, Banner> = {
  'update-required': { kind: 'update-required', labelKey: 'shl.banner.updateRequired' },
  reauth: { kind: 'reauth', labelKey: 'shl.banner.reauth' },
  offline: { kind: 'offline', labelKey: 'common.offline.banner' },
  held: { kind: 'held', labelKey: 'shl.banner.held' },
};

// SHL-025: one global banner slot, never stacked. the update message, then re-auth, then offline, then held commands.
export function selectBanner(input: BannerInput): Banner | undefined {
  if (input.updateRequired) return banners['update-required'];
  if (input.reauth) return banners.reauth;
  if (input.offline) return banners.offline;
  if (input.held > 0) return banners.held;
  return undefined;
}
