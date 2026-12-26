// How the sidebar stands: with words, or only pictures. Remembered on this device.
import { useEffect, useState } from 'react';

const KEY = 'fmw-side';

export function useSide() {
  const [small, setSmall] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved choice is only known in the browser
    try { if (globalThis.localStorage?.getItem(KEY) === 'icons') setSmall(true); } catch { /* full width */ }
  }, []);
  const flip = () => setSmall((was) => {
    try { if (was) globalThis.localStorage?.removeItem(KEY); else globalThis.localStorage?.setItem(KEY, 'icons'); } catch { /* kept until the page is closed */ }
    return !was;
  });
  return { small, flip };
}
