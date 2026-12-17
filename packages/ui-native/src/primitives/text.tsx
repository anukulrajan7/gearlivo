import { cva } from 'class-variance-authority';
import type { VariantProps } from 'class-variance-authority';
import { Text as RNText } from 'react-native';
import type { TextProps as RNTextProps } from 'react-native';
import { cn } from '../lib/cn.ts';

export const textVariants = cva('text-foreground', {
  variants: {
    variant: {
      body: 'text-body',
      bodyLg: 'text-body-lg',
      label: 'text-label',
      caption: 'text-caption text-muted-foreground',
      titleCard: 'text-title-card',
      titleSection: 'text-title-section',
      titlePage: 'text-title-page',
      displayNumber: 'text-display-number',
      monoSm: 'font-mono text-mono-sm',
      monoLg: 'font-mono text-mono-lg',
      monoXl: 'font-mono text-mono-xl',
    },
  },
  defaultVariants: { variant: 'body' },
});

export type TextProps = RNTextProps & VariantProps<typeof textVariants>;

export function Text({ className, variant, ...props }: TextProps) {
  // data-variant is the readable name of the type role, so a test can ask for mono-xl without the class engine.
  return <RNText data-variant={variant ?? 'body'} className={cn(textVariants({ variant }), className)} {...props} />;
}
