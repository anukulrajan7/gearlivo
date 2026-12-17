import { useT } from '@gearlivo/ui-web';
import horizontalDark from '../../../../docs/brand/logo-lockup-horizontal-dark.svg';
import horizontal from '../../../../docs/brand/logo-lockup-horizontal.svg';
import markDark from '../../../../docs/brand/logo-mark-dark.svg';
import mark from '../../../../docs/brand/logo-mark.svg';
import stackedDark from '../../../../docs/brand/logo-lockup-stacked-dark.svg';
import stacked from '../../../../docs/brand/logo-lockup-stacked.svg';

export type LogoVariant = 'horizontal' | 'mark' | 'stacked';

const artwork: Readonly<Record<LogoVariant, { readonly light: string; readonly dark: string }>> = {
  horizontal: { light: horizontal, dark: horizontalDark },
  mark: { light: mark, dark: markDark },
  stacked: { light: stacked, dark: stackedDark },
};

// DS-073: ink artwork from docs/brand, the -dark file in the dark theme. Never recoloured, animated or boxed. `decorative` hides a second copy from assistive technology.
export function Logo({ variant, className, decorative = false }: { readonly variant: LogoVariant; readonly className: string; readonly decorative?: boolean }) {
  const t = useT();
  const files = artwork[variant];
  return (
    <picture data-logo={variant}>
      <source media="(prefers-color-scheme: dark)" srcSet={files.dark} />
      <img src={files.light} alt={decorative ? '' : t('common.brand.logoAlt')} className={className} />
    </picture>
  );
}
