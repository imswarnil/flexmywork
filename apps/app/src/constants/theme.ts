// Flexmywork's colours, spacing and fonts for the app. The same palette as the website (docs/brand.md).
import '@/global.css';

import { Platform } from 'react-native';

export const Brand = { orange: '#ff5a1f', teal: '#1fa59c', sun: '#f2b705' } as const;

export const Colors = {
  light: {
    text: '#14161a',
    background: '#f6f4ee',
    backgroundElement: '#fffdf8',
    backgroundSelected: '#e9e5da',
    textSecondary: '#5d616b',
    line: '#dedad0',
    // Something that cannot be undone, a caution, and a thing that went well.
    danger: '#c2410c',
    warnBg: '#fff1c9', warnText: '#5b4300',
    okBg: '#d9f2ef', okText: '#0d4f4a',
    accentBg: '#ffe9df', accentText: '#a53408',
    shadow: 'rgba(20,22,26,0.18)',
  },
  dark: {
    text: '#f6f4ee',
    background: '#14161a',
    backgroundElement: '#1f2228',
    backgroundSelected: '#2c3038',
    textSecondary: '#a9adb6',
    line: '#343943',
    danger: '#ff8a5c',
    warnBg: '#3b3212', warnText: '#f7dc8a',
    okBg: '#12332f', okText: '#8fe0d6',
    accentBg: '#3d2015', accentText: '#ffb195',
    shadow: 'rgba(0,0,0,0.5)',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: { sans: 'system-ui', serif: 'ui-serif', rounded: 'ui-rounded', mono: 'ui-monospace' },
  default: { sans: 'normal', serif: 'serif', rounded: 'normal', mono: 'monospace' },
  web: { sans: 'var(--font-display)', serif: 'var(--font-serif)', rounded: 'var(--font-rounded)', mono: 'var(--font-mono)' },
});

export const Spacing = { half: 2, one: 4, two: 8, three: 16, four: 24, five: 32, six: 64 } as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 720;
