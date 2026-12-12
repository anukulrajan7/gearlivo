import type { LucideIcon } from 'lucide-react-native';
import { useColorScheme, View } from 'react-native';
import { theme } from '@gearlivo/tokens/native/theme';

export type ThemeColorName = keyof typeof theme.colors.light;

// DS-004: the system theme decides; there is no in-app switch (DS-OQ-02). Icons cannot take a class, so
// they read the token value from the generated theme file instead of a raw colour.
export function useThemeColor(name: ThemeColorName): string {
  const scheme = useColorScheme();
  return theme.colors[scheme === 'dark' ? 'dark' : 'light'][name];
}

export type IconSize = 16 | 20 | 24 | 32;

interface IconProps {
  glyph: LucideIcon;
  color: ThemeColorName;
  size?: IconSize;
  testID?: string;
}

// DS-066: 16 inside text, 20 in buttons, 24 and 32 for stand-alone. DS-014: an icon never stands alone,
// so it is hidden from screen readers and the text beside it carries the meaning.
export function Icon({ glyph: Glyph, color, size = 20, testID }: IconProps) {
  const value = useThemeColor(color);
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID={testID}>
      <Glyph aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" color={value} size={size} />
    </View>
  );
}
