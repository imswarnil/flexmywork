// The public page in a frame (`public/p/preview.html`), web only: we hand it the page, and answer the questions typed into its
// chat with the same code the API uses. Nothing it does is sent anywhere. Messages pass only between this window and that
// frame (same origin). Answers how many times the frame has begun, so whoever shows it knows when to look inside.
import { useEffect, useRef, useState, type RefObject } from 'react';

import { answer, suggest } from '../../../../../services/app/src/siteask.mjs';
import type { ChatSettings, PublicPage } from './site';

export function usePageFrame(frame: RefObject<HTMLIFrameElement | null>, page: PublicPage, chat: ChatSettings | null, /** The page is left as it is for now: somebody is writing on it. */ hold = false): number {
  const [ready, setReady] = useState(0);
  const now = useRef({ page, chat });
  useEffect(() => { now.current = { page, chat }; });
  useEffect(() => {
    const hear = (e: MessageEvent) => {
      if (e.origin !== location.origin || !frame.current || e.source !== frame.current.contentWindow || !e.data) return;
      if (e.data.fmw === 'ready') { setReady((n) => n + 1); return; }
      if (e.data.fmw !== 'ask' || typeof e.data.q !== 'string') return;
      const { page: p, chat: c } = now.current;
      if (c) frame.current.contentWindow?.postMessage({ fmw: 'answer', id: e.data.id, answer: answer(p, c, e.data.q.slice(0, 300)), write: !!c.write }, location.origin);
    };
    window.addEventListener('message', hear);
    return () => window.removeEventListener('message', hear);
  }, [frame]);
  // sent again only when something on the page is different
  const text = JSON.stringify({ page, chat: chat && (chat.ask || chat.write) ? { ask: chat.ask, write: chat.write, suggest: chat.ask ? suggest(page, chat) : [] } : null });
  useEffect(() => { if (ready && !hold) frame.current?.contentWindow?.postMessage({ fmw: 'page', ...JSON.parse(text) }, location.origin); }, [frame, ready, text, hold]);
  return ready;
}
