// After sign-in the address must not keep `?code=…&state=…`. `lib/session` takes them out as the app
// loads, but the router has often read the address by then and writes its own copy back. So once the
// router has drawn, this takes them out of the router's copy (by going to the same page without
// them), and checks the address itself a moment later. Shown nowhere: it only watches the address.
import { useGlobalSearchParams, usePathname, useRouter, type Href } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { BACK_KEYS, takeWanted, useSession } from '@/lib/session';

const inAddress = () => { try { if (location.pathname.startsWith('/authorize')) return false; const q = new URLSearchParams(location.search); return BACK_KEYS.some((k) => q.has(k)); } catch { return false; } };
/** The address as it is, without what the sign-in page added. */
function cleaned() {
  const q = new URLSearchParams(location.search);
  for (const k of BACK_KEYS) q.delete(k);
  return location.pathname + (q.toString() ? `?${q}` : '') + location.hash;
}

export function CleanAddress() {
  const params = useGlobalSearchParams();
  const path = usePathname();
  const router = useRouter();
  // A tool's request to connect carries a `state` of its own, which must stay (components/door/authorize).
  const inRouter = path !== '/authorize' && BACK_KEYS.some((k) => params[k] !== undefined);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const rest = Object.fromEntries(Object.entries(params).filter(([k]) => !(BACK_KEYS as readonly string[]).includes(k)));
    if (inRouter) router.replace({ pathname: path, params: rest } as Href);
    // The router writes the address after it draws; look again once it has, and a little later.
    const timers = [0, 300, 1200].map((ms) => setTimeout(() => { if (inAddress()) history.replaceState(history.state, '', cleaned()); }, ms));
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `params` is a new object on every draw; the two facts below are what matter
  }, [inRouter, path, router]);
  // Signed in: on to the page they asked for before.
  const { status, guest } = useSession();
  useEffect(() => {
    if (status !== 'in' || guest) return;
    const to = takeWanted();
    if (!to) return;
    const timer = setTimeout(() => router.replace(to as Href), 50);
    return () => clearTimeout(timer);
  }, [status, guest, router]);
  return null;
}
