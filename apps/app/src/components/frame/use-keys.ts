// The app's own keys: "/" or Cmd/Ctrl+K opens the search, "n" starts a new entry. They stay out of the way
// while somebody is typing or a window is open.
import { useEffect, useRef } from 'react';

const typing = (el: Element | null) => !!el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || (el as HTMLElement).isContentEditable);

export function useKeys({ onFind, onNew }: { onFind: () => void; onNew: () => void }) {
  const now = useRef({ onFind, onNew });
  useEffect(() => { now.current = { onFind, onNew }; });
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.repeat) return;
      if (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); now.current.onFind(); return; }
      if (e.metaKey || e.ctrlKey || typing(document.activeElement) || document.querySelector('[aria-modal="true"]')) return;
      if (e.key === '/') { e.preventDefault(); now.current.onFind(); }
      if (e.key === 'n') { e.preventDefault(); now.current.onNew(); }
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, []);
}
