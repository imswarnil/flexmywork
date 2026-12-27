// The way back from the payment page. It adds an email address and ids to the address: they are taken out as the page's
// file loads, before anything can read or count the address, and only the word we put there ourselves (`back`) is kept.
// What it says is never proof of a payment: the page then asks our server.
import { useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

export type Return = 'checkout' | 'cancelled';
/** Call once at the top of the page's file, with its own address. Gives a hook for the page. */
export function payReturn(path: string) {
  let from: Return | null = null;
  const take = () => {
    if (Platform.OS !== 'web' || typeof location === 'undefined' || !location.pathname.startsWith(path) || !/[?&]back=/.test(location.search)) return;
    const said = new URLSearchParams(location.search).get('back');
    if (said === 'checkout' || said === 'cancelled') from = said;
    history.replaceState(history.state, '', location.pathname);
  };
  take();
  return function useReturn(): Return | null {
    const router = useRouter();
    const [back] = useState(from);
    useEffect(() => {
      from = null;   // told once: opening the page again later is not coming back from paying
      // The router may have read the address first and write its own copy back, so look again once it has drawn.
      if (back) router.replace(path as Href);
      const timers = [0, 300, 1200].map((ms) => setTimeout(take, ms));
      return () => timers.forEach(clearTimeout);
    }, [back, router]);
    return back;
  };
}
