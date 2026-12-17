import type { LucideIcon } from 'lucide-react';

export type IconSize = 16 | 20 | 24 | 32;

// DS-066: stroke 2 at 16 px and 1.75 at 20, 24 and 32 px, drawn non-scaling, so the attribute is the real stroke.
const STROKE: Record<IconSize, number> = { 16: 2, 20: 1.75, 24: 1.75, 32: 1.75 };

export interface IconProps {
  as: LucideIcon;
  size?: IconSize;
  className?: string;
  name?: string;
}

// DS-041: every icon is decorative to assistive technology. Status is carried by the adjacent text.
export function Icon({ as: Glyph, size = 20, className, name }: IconProps) {
  return <Glyph aria-hidden="true" size={size} strokeWidth={STROKE[size]} nonScalingStroke className={className} data-icon={name} />;
}
