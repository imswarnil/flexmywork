// The two thin strips around the app: the one that says you are a guest (top, always there in guest
// mode) and the one that asks about analytics (bottom, once).
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';

import { Brand, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { analyticsOn, choice, decide } from '@/lib/analytics';
import { config } from '@/lib/config';
import { useSession } from '@/lib/session';

import { startTour, tourPossible } from './tour';
import { Outside, T } from './ui';

export function GuestStrip() {
  const { guest, leaveGuest } = useSession(), narrow = useWindowDimensions().width < 640;
  if (!guest) return null;
  return (
    <View style={styles.guest} accessibilityRole="summary">
      <T size="sm" style={styles.guestText}><T size="sm" bold style={styles.ink}>Guest mode.</T>{narrow ? ' Nothing is saved.' : ' This is a made-up person. Nothing you write is saved.'}</T>
      {tourPossible && <Pressable onPress={startTour} accessibilityRole="button" style={({ pressed }) => pressed && styles.pressed}><T size="sm" bold style={[styles.ink, styles.tour]}>Show me around</T></Pressable>}
      <Pressable onPress={leaveGuest} accessibilityRole="button" accessibilityLabel="Leave guest mode and sign in" style={({ pressed }) => [styles.guestButton, pressed && styles.pressed]}>
        <T size="sm" bold style={styles.paper}>Sign in</T>
      </Pressable>
    </View>
  );
}

/** Asks once whether cookies may be used. Shown only where analytics runs at all. */
export function ConsentStrip() {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  // Read after the first paint: the page built ahead of time cannot know the answer.
  useEffect(() => {
    if (!analyticsOn() || choice() !== null) return;
    const timer = setTimeout(() => setOpen(true), 2500);
    return () => clearTimeout(timer);
  }, []);
  if (!open) return null;
  const answer = (yes: boolean) => { decide(yes); setOpen(false); };
  return (
    <View style={[styles.consent, { backgroundColor: theme.backgroundElement, borderColor: theme.line }]} accessibilityRole="alert" accessibilityLabel="May we remember this browser?">
      <T size="sm" style={styles.consentText}>We count which pages and features are used, never what you write. May we also remember this browser and keep the steps of your visits with your email address, so we can help you better? This uses cookies and Google Analytics. <Outside href={`${config.site}/privacy`}>How it works</Outside></T>
      <View style={styles.consentButtons}>
        <Pressable onPress={() => answer(false)} accessibilityRole="button" style={[styles.choice, { borderColor: theme.line }]}><T size="sm" bold>No thanks</T></Pressable>
        <Pressable onPress={() => answer(true)} accessibilityRole="button" style={[styles.choice, { borderColor: theme.text, backgroundColor: theme.text }]}><T size="sm" bold style={{ color: theme.background }}>Allow</T></Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.7 },
  ink: { color: '#14161a' },
  tour: { textDecorationLine: 'underline' },
  paper: { color: '#f6f4ee' },
  guest: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.three, backgroundColor: Brand.sun, paddingVertical: 6, paddingHorizontal: Spacing.three },
  guestText: { color: '#14161a', flexShrink: 1 },
  guestButton: { backgroundColor: '#14161a', borderRadius: 9, paddingVertical: 4, paddingHorizontal: Spacing.three },
  consent: { position: 'absolute', left: Spacing.three, right: Spacing.three, bottom: Spacing.three, maxWidth: 720, marginHorizontal: 'auto', borderWidth: 1, borderRadius: 16, padding: Spacing.three, gap: Spacing.two + 2, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', shadowColor: '#000', shadowOpacity: 0.16, shadowRadius: 24, shadowOffset: { width: 0, height: 8 } },
  consentText: { flex: 1, flexBasis: 300 },
  consentButtons: { flexDirection: 'row', gap: Spacing.two },
  choice: { borderWidth: 1, borderRadius: 9, paddingVertical: 6, paddingHorizontal: Spacing.three },
});
