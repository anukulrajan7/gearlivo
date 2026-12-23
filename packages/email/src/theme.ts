import { theme } from '@gearlivo/tokens/native/theme';

const pick = (mode: 'light' | 'dark') => ({
  background: theme.colors[mode].background,
  foreground: theme.colors[mode].foreground,
  muted: theme.colors[mode]['muted-foreground'],
  link: theme.colors[mode].link,
  border: theme.colors[mode].border,
});

export const emailColours = { light: pick('light'), dark: pick('dark') };
