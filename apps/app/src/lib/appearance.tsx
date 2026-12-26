// Light or dark. The app follows the device by default; a person can pick one, and the choice is
// remembered on this device (web: localStorage). Every colour on screen comes from `useTheme()`,
// which reads the scheme from here.
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

export const APPEARANCES = ['system', 'light', 'dark'] as const;
export type Appearance = (typeof APPEARANCES)[number];
export type Scheme = 'light' | 'dark';

const KEY = 'fmw-theme';
const Ctx = createContext<{ appearance: Appearance; scheme: Scheme; setAppearance: (a: Appearance) => void }>({ appearance: 'system', scheme: 'light', setAppearance: () => {} });

const PAGE: Record<Scheme, string> = { light: Colors.light.background, dark: Colors.dark.background };

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const system: Scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const [appearance, setChoice] = useState<Appearance>('system');
  // Read after the first paint, so the page built ahead of time and the browser agree.
  useEffect(() => {
    try {
      const kept = globalThis.localStorage?.getItem(KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved choice is only known in the browser
      if (kept === 'light' || kept === 'dark') setChoice(kept);
    } catch { /* follows the device */ }
  }, []);
  const scheme: Scheme = appearance === 'system' ? system : appearance;
  // Web: the page behind the app, the scroll bars and the form controls follow too.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    document.documentElement.style.colorScheme = scheme;
    document.documentElement.style.backgroundColor = PAGE[scheme];
    document.body.style.backgroundColor = PAGE[scheme];
    document.documentElement.dataset.theme = scheme;
  }, [scheme]);
  const value = useMemo(() => ({
    appearance, scheme,
    setAppearance: (a: Appearance) => {
      setChoice(a);
      try { if (a === 'system') globalThis.localStorage?.removeItem(KEY); else globalThis.localStorage?.setItem(KEY, a); } catch { /* kept until the page is closed */ }
    },
  }), [appearance, scheme]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useAppearance = () => useContext(Ctx);
