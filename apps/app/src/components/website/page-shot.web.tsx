// A small live picture of the public page: the page itself in a frame, drawn wide and made smaller. It is asked for
// only when it comes into view, so a gallery of themes does not load them all at once. It cannot be pressed or
// reached with the keyboard: it is a picture of something else.
import { useEffect, useRef, useState } from 'react';

import './website.css';
import type { PublicPage } from './site';

const WIDE = 1200;
export function PageShot({ page }: { page: PublicPage }) {
  const box = useRef<HTMLDivElement>(null), frame = useRef<HTMLIFrameElement>(null);
  const [near, setNear] = useState(false), [ready, setReady] = useState(0), [width, setWidth] = useState(0);
  useEffect(() => {
    if (!box.current) return;
    const seen = new IntersectionObserver((all) => { if (all.some((one) => one.isIntersecting)) { setNear(true); seen.disconnect(); } }, { rootMargin: '160px' });
    const size = new ResizeObserver(([one]) => setWidth(one.contentRect.width));
    seen.observe(box.current); size.observe(box.current);
    return () => { seen.disconnect(); size.disconnect(); };
  }, []);
  useEffect(() => {
    const hear = (e: MessageEvent) => { if (e.origin === location.origin && frame.current && e.source === frame.current.contentWindow && e.data?.fmw === 'ready') setReady((n) => n + 1); };
    window.addEventListener('message', hear);
    return () => window.removeEventListener('message', hear);
  }, []);
  const text = JSON.stringify(page);
  useEffect(() => { if (ready) frame.current?.contentWindow?.postMessage({ fmw: 'page', page: JSON.parse(text), chat: null }, location.origin); }, [ready, text]);
  return (
    <div ref={box} className="site-shot" style={{ '--scale': (width || 180) / WIDE } as React.CSSProperties} aria-hidden="true">
      {near && <iframe ref={frame} src="/p/preview.html" title="" tabIndex={-1} />}
    </div>
  );
}
