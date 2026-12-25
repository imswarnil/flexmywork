import { DarkTheme, DefaultTheme, ThemeProvider, usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { useColorScheme, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import AppTabs from '@/components/app-tabs';
import { SignIn } from '@/components/sign-in';
import { ConsentStrip, GuestStrip } from '@/components/strips';
import { StoreProvider } from '@/data/store';
import { WorkProvider } from '@/data/work';
import { useTheme } from '@/hooks/use-theme';
import { routeName, startAnalytics, track } from '@/lib/analytics';
import { config } from '@/lib/config';
import { SessionProvider, useSession } from '@/lib/session';

/** Counts the app being opened, a sign-in, and each page as it is shown. Names only: see lib/analytics. */
function Counting() {
  const { status, guest } = useSession();
  const path = usePathname();
  const opened = useRef(false);
  const mode = guest ? 'guest' : config.mode === 'sample' ? 'sample' : 'account';
  useEffect(() => {
    if (status === 'loading' || opened.current) return;
    opened.current = true;
    startAnalytics();
    track('app_opened', { mode });
  }, [status, mode]);
  // A sign-in sends the person away and back, so "signed in" is: back, with a token, and not counted yet in this tab.
  useEffect(() => {
    if (status === 'out') { try { sessionStorage.removeItem('counted-in'); } catch { /* nothing kept */ } }
    if (status !== 'in' || guest || config.mode === 'sample') return;
    try { if (sessionStorage.getItem('counted-in')) return; sessionStorage.setItem('counted-in', '1'); } catch { return; }
    track('signed_in');
  }, [status, guest]);
  useEffect(() => {
    if (status === 'in') track('page_viewed', { route: routeName(path), mode });
  }, [status, path, mode]);
  return null;
}

// The tabs for a signed-in person or a guest, the sign-in screen otherwise. The sample build is always
// signed in. The store is made again when guest mode starts or ends, so the two never share data.
function Gate() {
  const { status, guest } = useSession();
  const theme = useTheme();
  return (
    <StoreProvider key={guest ? 'guest' : 'account'}>
      <WorkProvider>
      <Counting />
      {status === 'in' ? <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }} edges={guest ? ['top'] : []}><GuestStrip /><View style={{ flex: 1, minHeight: 0 }}><AppTabs /></View></SafeAreaView> : <SignIn />}
      <ConsentStrip />
      </WorkProvider>
    </StoreProvider>
  );
}

export default function RootLayout() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <SessionProvider><Gate /></SessionProvider>
    </ThemeProvider>
  );
}
