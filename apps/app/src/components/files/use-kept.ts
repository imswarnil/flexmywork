// A choice kept on this device (grid or list, the order), read after the first paint. Not a document
// and nothing about one: only how the page looks.
import { useEffect, useState } from 'react';

export function useKept<V extends string>(key: string, options: readonly V[], first: V): [V, (v: V) => void] {
  const [value, setValue] = useState<V>(first);
  useEffect(() => {
    try {
      const kept = globalThis.localStorage?.getItem(key) as V | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the kept choice is only known in the browser
      if (kept && options.includes(kept)) setValue(kept);
    } catch { /* the first choice stays */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read once
  }, []);
  return [value, (v) => { setValue(v); try { globalThis.localStorage?.setItem(key, v); } catch { /* kept until the page is closed */ } }];
}
