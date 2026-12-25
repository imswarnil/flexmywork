// Small pieces the web editor and the Website page are built from: the theme's colours as CSS
// variables, buttons, a switch, a row of choices, a dialog, and a small preview of a page.
import './editor.css';

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { Icon, type IconName } from '@/components/icon';
import { PAPERS, type Design, type Doc } from '@/data/resume-doc';
import { useTheme } from '@/hooks/use-theme';

import { Sheet } from './sheet';

/** The app's colours for the scheme in use, for the CSS files that draw the editor. */
export function useVars(): CSSProperties {
  const t = useTheme();
  return { '--re-bg': t.background, '--re-el': t.backgroundElement, '--re-sel': t.backgroundSelected, '--re-text': t.text, '--re-soft': t.textSecondary, '--re-line': t.line, '--re-accent': '#ff5a1f', '--re-teal': '#1fa59c' } as CSSProperties;
}

const never = () => () => {};
/** False while the page is built ahead of time and on the first draw in the browser, true after. */
export const useInBrowser = () => useSyncExternalStore(never, () => true, () => false);

/** How wide an element is on screen, kept up to date. */
export function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver((all) => setWidth(Math.round(all[0].contentRect.width)));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return [ref, width];
}

export function IconBtn({ icon, label, onPress, disabled, on, size = 16 }: { icon: IconName; label: string; onPress?: () => void; disabled?: boolean; on?: boolean; size?: number }) {
  return <button type="button" className="re-icon" title={label} aria-label={label} aria-pressed={on} disabled={disabled} onClick={onPress}><Icon name={icon} size={size} tone={on === false ? 'soft' : undefined} /></button>;
}

export function Btn({ children, icon, onPress, main, small, log, disabled, label }: { children: ReactNode; icon?: IconName; onPress?: () => void; main?: boolean; small?: boolean; log?: boolean; disabled?: boolean; label?: string }) {
  const t = useTheme();
  return (
    <button type="button" className={`re-btn${main ? ' is-main' : ''}${small ? ' is-small' : ''}${log ? ' is-log' : ''}`} onClick={onPress} disabled={disabled} aria-label={label}>
      {icon && <Icon name={icon} size={small ? 13 : 15} color={main ? t.background : undefined} />}{children}
    </button>
  );
}

export function Switch({ on, onChange, children }: { on: boolean; onChange: (on: boolean) => void; children: ReactNode }) {
  return <button type="button" role="switch" aria-checked={on} className="re-switch" onClick={() => onChange(!on)}><span>{children}</span><i /></button>;
}

export function Seg<V extends string>({ options, value, onChange, label }: { options: readonly { id: V; label: string }[]; value: V; onChange: (v: V) => void; label: string }) {
  return <div className="re-seg" role="group" aria-label={label}>{options.map((o) => <button type="button" key={o.id} aria-pressed={o.id === value} onClick={() => onChange(o.id)}>{o.label}</button>)}</div>;
}

/** A dialog over the whole window. Escape and a click outside close it. */
export function Modal({ title, lede, onClose, children, foot, wide }: { title: string; lede?: string; onClose: () => void; children: ReactNode; foot?: ReactNode; wide?: boolean }) {
  const vars = useVars();
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [onClose]);
  return createPortal(
    <div className="re-modal" style={vars} onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`re-dialog${wide ? ' is-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="re-dialog-head"><div style={{ flex: 1 }}><h2>{title}</h2>{lede && <p>{lede}</p>}</div><IconBtn icon="x" label="Close" onPress={onClose} /></div>
        <div className="re-dialog-body">{children}</div>
        {foot && <div className="re-dialog-foot">{foot}</div>}
      </div>
    </div>,
    document.body,
  );
}

/** The first page of a resume, small, in any look. */
export function Thumb({ doc, design }: { doc: Doc; design?: Design }) {
  const [ref, width] = useWidth<HTMLSpanElement>();
  const paper = PAPERS[(design ?? doc.design).paper];
  const scale = width / (paper.w * (96 / 25.4));
  return (
    <span className="re-tile-page" ref={ref} style={{ aspectRatio: `${paper.w} / ${paper.h}` }} aria-hidden>
      {width > 0 && <span style={{ display: 'block', transform: `scale(${scale})`, transformOrigin: '0 0', width: `${paper.w}mm` }}><Sheet doc={doc} design={design} thumb /></span>}
    </span>
  );
}
