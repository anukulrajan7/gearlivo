import type { RandomSource } from '@gearlivo/domain';

export interface LinkLimits {
  ipPerMinute: number;
  ipFailedLookupsPerWindow: number;
  ipFailedLookupWindowSeconds: number;
  tokenResolvesPerMinute: number;
  tokenSubmitsPerMinute: number;
  otpRequestsPerHour: number;
  otpVerifyAttemptsPerHour: number;
  otpCooldownSeconds: number;
  otpCodeLifetimeSeconds: number;
  otpWrongAttempts: number;
  grantLifetimeSeconds: number;
  forwardingNetworks: number;
  forwardingWindowSeconds: number;
}

// LNK-036, LNK-017, LNK-019, LNK-016 (LNK-OQ-04). The numbers live here once; routes read them from this object.
export const defaultLinkLimits: LinkLimits = {
  ipPerMinute: 120,
  ipFailedLookupsPerWindow: 20,
  ipFailedLookupWindowSeconds: 600,
  tokenResolvesPerMinute: 30,
  tokenSubmitsPerMinute: 10,
  otpRequestsPerHour: 3,
  otpVerifyAttemptsPerHour: 10,
  otpCooldownSeconds: 30,
  otpCodeLifetimeSeconds: 600,
  otpWrongAttempts: 5,
  grantLifetimeSeconds: 900,
  forwardingNetworks: 3,
  forwardingWindowSeconds: 86_400,
};

export interface LinksConfig {
  /** LINK_SEAL_KEY, already decoded to 32 bytes. */
  sealKey: Buffer;
  /** Public base of the link page, for example https://app.example.com/l. The token is appended after one slash. */
  baseUrl: string;
  random: RandomSource;
  limits?: Partial<LinkLimits>;
}
