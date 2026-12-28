// The preview is the real public page (`public/p/`), in a frame: what a visitor gets is what is shown.
// What passes between us and that frame is in use-page-frame.ts.
import { useEffect, useRef, useState } from 'react';

import './website.css';
import { useTheme } from '@/hooks/use-theme';

import type { ChatSettings, PublicPage } from './site';
import { usePageFrame } from './use-page-frame';

type PreviewProps = { page: PublicPage; device: 'desktop' | 'phone'; address: string; chat: ChatSettings | null };
const WIDE = 1200;   // a desktop page is drawn this wide, then made smaller to fit

export function SitePreview({ page, device, address, chat }: PreviewProps) {
  const theme = useTheme();
  const frame = useRef<HTMLIFrameElement>(null), box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  usePageFrame(frame, page, chat);
  useEffect(() => {
    if (!box.current) return;
    const watch = new ResizeObserver(([one]) => setWidth(one.contentRect.width));
    watch.observe(box.current);
    return () => watch.disconnect();
  }, []);

  const scale = device === 'desktop' && width > 0 && width < WIDE ? width / WIDE : 1;
  return (
    <div className="site-frame" data-device={device} style={{ '--line': theme.line, '--ink': theme.textSecondary, '--bar': theme.backgroundElement, '--scale': scale } as React.CSSProperties}>
      <div className="site-bar" aria-hidden="true"><i /><i /><i /><span>{address}</span></div>
      <div className="site-view" ref={box}><iframe ref={frame} src="/p/preview.html" title="Your page, as a visitor sees it" /></div>
    </div>
  );
}
