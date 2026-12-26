// The preview is the real public page (`public/p/`), in a frame: what a visitor gets is what is shown.
// We hand it the page and answer the questions typed into its chat, with the same code the API uses.
// Nothing it does is sent anywhere. Messages pass only between this window and that frame (same origin).
import { useEffect, useRef, useState } from 'react';

import './website.css';
import { useTheme } from '@/hooks/use-theme';

import { answer, suggest } from '../../../../../services/app/src/siteask.mjs';
import type { ChatSettings, PublicPage } from './site';

type PreviewProps = { page: PublicPage; device: 'desktop' | 'phone'; address: string; chat: ChatSettings | null };
const WIDE = 1200;   // a desktop page is drawn this wide, then made smaller to fit

export function SitePreview({ page, device, address, chat }: PreviewProps) {
  const theme = useTheme();
  const frame = useRef<HTMLIFrameElement>(null), box = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(0);
  const [width, setWidth] = useState(0);
  const now = useRef({ page, chat });
  useEffect(() => { now.current = { page, chat }; });

  useEffect(() => {
    const hear = (e: MessageEvent) => {
      if (e.origin !== location.origin || !frame.current || e.source !== frame.current.contentWindow || !e.data) return;
      if (e.data.fmw === 'ready') { setReady((n) => n + 1); return; }
      if (e.data.fmw !== 'ask' || typeof e.data.q !== 'string') return;
      const { page: p, chat: c } = now.current;
      frame.current.contentWindow?.postMessage({ fmw: 'answer', id: e.data.id, answer: answer(p, c, e.data.q.slice(0, 300)), write: !!c?.write }, location.origin);
    };
    window.addEventListener('message', hear);
    return () => window.removeEventListener('message', hear);
  }, []);
  // sent again only when something on the page is different
  const text = JSON.stringify({ page, chat: chat && (chat.ask || chat.write) ? { ask: chat.ask, write: chat.write, suggest: chat.ask ? suggest(page, chat) : [] } : null });
  useEffect(() => { if (ready) frame.current?.contentWindow?.postMessage({ fmw: 'page', ...JSON.parse(text) }, location.origin); }, [ready, text]);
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
      <div className="site-view" ref={box}><iframe ref={frame} src="/p/index.html#preview" title="Your page, as a visitor sees it" /></div>
    </div>
  );
}
