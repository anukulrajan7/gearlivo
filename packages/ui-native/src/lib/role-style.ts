import type { FeedbackRole } from '@gearlivo/tokens';
import type { ThemeColorName } from './theme.tsx';

export type Appearance = 'quiet' | 'subtle' | 'solid' | 'outline';
export type BadgeContext = 'row' | 'header';

// DS-067: in a row, success and info are quiet, warning, danger and ai are subtle, neutral is outlined.
// In a header success and info are subtle too. Icon and word stay on every appearance (DS-014).
export function appearanceFor(role: FeedbackRole, context: BadgeContext): Appearance {
  switch (role) {
    case 'success':
    case 'info':
      return context === 'header' ? 'subtle' : 'quiet';
    case 'warning':
    case 'danger':
    case 'ai':
      return 'subtle';
    case 'neutral':
      return 'outline';
  }
}

// Whole class names, written out, so the Tailwind scan finds each one.
const subtleBox: Record<FeedbackRole, string> = {
  success: 'bg-success-subtle',
  warning: 'bg-warning-subtle',
  danger: 'bg-danger-subtle',
  info: 'bg-info-subtle',
  neutral: 'bg-neutral-subtle',
  ai: 'bg-ai-subtle',
};

const subtleText: Record<FeedbackRole, string> = {
  success: 'text-success-subtle-foreground',
  warning: 'text-warning-subtle-foreground',
  danger: 'text-danger-subtle-foreground',
  info: 'text-info-subtle-foreground',
  neutral: 'text-neutral-subtle-foreground',
  ai: 'text-ai-subtle-foreground',
};

const solidBox: Record<FeedbackRole, string> = {
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  info: 'bg-info',
  neutral: 'bg-neutral',
  ai: 'bg-ai',
};

const solidText: Record<FeedbackRole, string> = {
  success: 'text-success-foreground',
  warning: 'text-warning-foreground',
  danger: 'text-danger-foreground',
  info: 'text-info-foreground',
  neutral: 'text-neutral-foreground',
  ai: 'text-ai-foreground',
};

export function boxClass(role: FeedbackRole, appearance: Appearance): string {
  switch (appearance) {
    case 'quiet':
      return '';
    case 'subtle':
      return subtleBox[role];
    case 'solid':
      return solidBox[role];
    case 'outline':
      return 'border border-border bg-card';
  }
}

export function textClass(role: FeedbackRole, appearance: Appearance): string {
  switch (appearance) {
    case 'quiet':
    case 'outline':
      return 'text-foreground';
    case 'subtle':
      return subtleText[role];
    case 'solid':
      return solidText[role];
  }
}

const iconColor: Record<FeedbackRole, ThemeColorName> = {
  success: 'success-icon',
  warning: 'warning-icon',
  danger: 'danger-icon',
  info: 'info-icon',
  neutral: 'neutral-icon',
  ai: 'ai-icon',
};

export function iconColorFor(role: FeedbackRole, appearance: Appearance): ThemeColorName {
  if (appearance === 'quiet') return 'muted-foreground';
  if (appearance === 'solid') return `${role}-foreground`;
  return iconColor[role];
}
