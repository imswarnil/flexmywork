// A small live picture of the public page: the page itself in a frame, drawn wide and made smaller. It is asked for
// only when it comes into view, so a gallery of themes does not load them all at once. It cannot be pressed or
// reached with the keyboard: it is a picture of something else.
import { useEffect, useRef, useState } from 'react';

import './website.css';
import type { PublicPage } from './site';
import { usePageFrame } from './use-page-frame';

const WIDE = 1200;
export function PageShot({ page, big }: { page: PublicPage; /** As wide as the page it stands on, not a small one in a gallery. */ big?: boolean }) {
  const box = useRef<HTMLDivElement>(null), frame = useRef<HTMLIFrameElement>(null);
  const [near, setNear] = useState(false), [width, setWidth] = useState(0);
  useEffect(() => {
    if (!box.current) return;
    const seen = new IntersectionObserver((all) => { if (all.some((one) => one.isIntersecting)) { setNear(true); seen.disconnect(); } }, { rootMargin: '160px' });
    const size = new ResizeObserver(([one]) => setWidth(one.contentRect.width));
    seen.observe(box.current); size.observe(box.current);
    return () => { seen.disconnect(); size.disconnect(); };
  }, []);
  usePageFrame(frame, page, null);
  return (
    <div ref={box} className={big ? 'site-shot is-big' : 'site-shot'} style={{ '--scale': (width || 180) / WIDE } as React.CSSProperties} aria-hidden="true">
      {near && <iframe ref={frame} src="/p/preview.html" title="" tabIndex={-1} />}
    </div>
  );
}
