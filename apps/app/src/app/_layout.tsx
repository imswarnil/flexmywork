import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import { useColorScheme } from 'react-native';

import AppTabs from '@/components/app-tabs';
import { SignIn } from '@/components/sign-in';
import { StoreProvider } from '@/data/store';
import { SessionProvider, useSession } from '@/lib/session';

// The tabs for a signed-in person, the sign-in screen otherwise. Sample mode is always signed in.
function Gate() {
  return useSession().status === 'in' ? <AppTabs /> : <SignIn />;
}

export default function RootLayout() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <SessionProvider><StoreProvider><Gate /></StoreProvider></SessionProvider>
    </ThemeProvider>
  );
}
