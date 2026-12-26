// The app's icons: one line-drawn set (Feather), so every button, menu and label uses the same pictures.
// No letter or symbol from a font is used as an icon anywhere; use this instead.
import Feather from '@expo/vector-icons/Feather';
import type { ComponentProps } from 'react';
import type { StyleProp, TextStyle } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

export type IconName = ComponentProps<typeof Feather>['name'];

/** `tone="soft"` is the grey of secondary text; `color` wins over both. Icons are decoration: the
 *  thing they sit in carries the label for a screen reader. */
export function Icon({ name, size = 16, tone, color, style }: { name: IconName; size?: number; tone?: 'text' | 'soft'; color?: string; style?: StyleProp<TextStyle> }) {
  const theme = useTheme();
  return <Feather name={name} size={size} color={color ?? (tone === 'soft' ? theme.textSecondary : theme.text)} style={[{ lineHeight: size }, style]} aria-hidden />;
}
