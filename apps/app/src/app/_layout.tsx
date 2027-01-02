import { DarkTheme, DefaultTheme, ThemeProvider, usePathname } from 'expo-router';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import AppTabs from '@/components/app-tabs';
import { CleanAddress } from '@/components/clean-address';
import { LinkKeys } from '@/components/link-keys';
import { FirstMark, FrameWait } from '@/components/skeleton';
import { SignIn } from '@/components/sign-in';
import { Authorize } from '@/components/door/authorize';
import { ConsentStrip, GuestStrip } from '@/components/strips';
import { Tour } from '@/components/tour';
import { Welcome } from '@/components/welcome';
import { InboxProvider } from '@/data/inbox';
import { StoreProvider } from '@/data/store';
import { WorkProvider } from '@/data/work';
import { useTheme } from '@/hooks/use-theme';
import { routeName, startAnalytics, track } from '@/lib/analytics';
import { AppearanceProvider, useAppearance } from '@/lib/appearance';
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
//
// The pages built ahead of time know nothing of this person: not the window's size, the time, the
// colours they chose or whether they are signed in. So the built page is an empty one in the page's
// colour, and the app is drawn in the browser. Drawing it ahead of time only made React throw the
// result away (a hydration mismatch on every page).
const never = () => () => {};
function Gate() {
  const { status, guest } = useSession();
  const asking = usePathname() === '/authorize';   // a tool asks to connect: only a signed-in person can answer
  const theme = useTheme(), { width } = useWindowDimensions();
  const inBrowser = useSyncExternalStore(never, () => true, () => false);
  if (!inBrowser) return <FirstMark />;
  if (status === 'loading') return <FrameWait wide={width >= 900} />;
  return (
    <StoreProvider key={guest ? 'guest' : 'account'}>
      <WorkProvider>
      <InboxProvider>
      <Counting />
      <CleanAddress /><LinkKeys />
      {asking ? (status === 'in' && !guest ? <Authorize /> : <SignIn asked />) : status === 'in' ? <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }} edges={guest ? ['top'] : []}><GuestStrip /><View style={{ flex: 1, minHeight: 0 }}><AppTabs /></View><Welcome /><Tour /></SafeAreaView> : <SignIn />}
      <ConsentStrip />
      </InboxProvider>
      </WorkProvider>
    </StoreProvider>
  );
}

function Themed() {
  const { scheme } = useAppearance();
  const theme = useTheme();
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  return (
    <ThemeProvider value={{ ...base, colors: { ...base.colors, background: theme.background, card: theme.backgroundElement, text: theme.text, border: theme.line, primary: theme.text } }}>
      <SessionProvider><Gate /></SessionProvider>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return <AppearanceProvider><Themed /></AppearanceProvider>;
}
