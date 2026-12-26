// Flexmywork's colours, spacing and fonts for the app. The same palette as the website (docs/brand.md).
import '@/global.css';

import { Platform } from 'react-native';

export const Brand = { orange: '#ff5a1f', teal: '#1fa59c', sun: '#f2b705' } as const;

// The same colours as the team's console (infra/admin/admin.css), so the two look like one product.
// background: the page. backgroundElement: a card. raised: what floats over or sits on a card (menus, the
// secondary button, the chosen tab). sunken: a quiet well. side: the sidebar. backgroundSelected: chosen,
// pressed, or the empty part of a bar. chosen: the chosen tab in a well. heat: none, few, some and many entries in a day. line, edge: a soft border and one for things you can use.
export const Colors = {
  light: {
    text: '#16181d', text2: '#393c44', textSecondary: '#5a5d66', faint: '#666972',
    background: '#f7f6f3', backgroundElement: '#ffffff', raised: '#ffffff', chosen: '#ffffff', sunken: '#f3f1ec', side: '#f2f0ea',
    backgroundSelected: '#ebe8e1', hover: 'rgba(22,24,29,0.045)',
    line: '#e7e3da', edge: '#d5d0c4',
    onText: '#ffffff',
    // Something that cannot be undone, a caution, a thing that went well, something new, something to know.
    danger: '#a92a0c', dangerBg: '#fde6de',
    warnBg: '#fcefc6', warnText: '#6a4b00',
    okBg: '#dcf2ee', okText: '#0c5f57',
    accentBg: '#ffe8dc', accentText: '#9b3306',
    infoBg: '#e4ecfa', infoText: '#2a4e8f',
    // Orange that can be read as text or a small picture on a light page.
    accent: '#c2410c',
    heat: ['#ebe8e1', '#f9c3ad', '#ff8f66', '#ff5a1f'],
    shadow: 'rgba(22,24,29,0.24)',
    lift: '0 1px 2px rgba(22,24,29,0.05)',
    float: '0 0 0 1px rgba(22,24,29,0.06), 0 12px 40px -8px rgba(22,24,29,0.24)',
  },
  dark: {
    text: '#f3f2ee', text2: '#d3d4d8', textSecondary: '#a9acb5', faint: '#9598a2',
    background: '#101113', backgroundElement: '#17181b', raised: '#1e2024', chosen: '#3d4048', sunken: '#24262b', side: '#0c0d0f',
    backgroundSelected: '#2a2c32', hover: 'rgba(255,255,255,0.055)',
    line: '#282a2f', edge: '#3a3d44',
    onText: '#16181d',
    danger: '#ff9a7e', dangerBg: '#3b1d15',
    warnBg: '#332a12', warnText: '#eec868',
    okBg: '#14302d', okText: '#6cd3c6',
    accentBg: '#3a2116', accentText: '#ffab87',
    infoBg: '#1b2741', infoText: '#a3c0f7',
    accent: '#ff9d75',
    heat: ['#2a2c32', '#6b3019', '#b8471f', '#ff6a33'],
    shadow: 'rgba(0,0,0,0.6)',
    lift: '0 1px 2px rgba(0,0,0,0.3)',
    float: '0 0 0 1px rgba(255,255,255,0.09), 0 18px 48px -8px rgba(0,0,0,0.75)',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: { sans: 'system-ui', display: 'system-ui', serif: 'ui-serif', rounded: 'ui-rounded', mono: 'ui-monospace' },
  default: { sans: 'normal', display: 'normal', serif: 'serif', rounded: 'normal', mono: 'monospace' },
  web: { sans: 'var(--font-text)', display: 'var(--font-display)', serif: 'var(--font-serif)', rounded: 'var(--font-rounded)', mono: 'var(--font-mono)' },
});

export const Spacing = { half: 2, one: 4, two: 8, three: 16, four: 24, five: 32, six: 64 } as const;

/** Corners: a small thing (pill), a control (button, box), a card, a window. */
export const Radius = { pill: 7, control: 9, card: 14, window: 18 } as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 720;
