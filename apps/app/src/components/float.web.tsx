// The browser's half of float.tsx: over the page, under its box, and moving with it.
import { useLayoutEffect, useState, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import type { View } from 'react-native';

import './float.css';

export function Float({ under, children }: { under: RefObject<ComponentRef<typeof View> | null>; children: ReactNode }) {
  const [at, setAt] = useState<{ left: number; top: number; width: number } | null>(null);
  useLayoutEffect(() => {
    const look = () => { const r = (under.current as unknown as HTMLElement | null)?.getBoundingClientRect(); if (r) setAt((a) => (a && a.left === r.left && a.top === r.bottom && a.width === r.width ? a : { left: r.left, top: r.bottom, width: r.width })); };
    look();
    window.addEventListener('scroll', look, true); window.addEventListener('resize', look);
    return () => { window.removeEventListener('scroll', look, true); window.removeEventListener('resize', look); };
  }, [under]);
  // A press on the list must not take the typing away from the box before it is heard.
  return at && createPortal(<div className="float" style={at} onMouseDown={(e) => e.preventDefault()}>{children}</div>, document.body);
}
