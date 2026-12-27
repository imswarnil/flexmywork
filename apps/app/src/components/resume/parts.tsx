// Small pieces the resume pages are built from: the theme's colours as CSS variables, buttons, a
// switch, a row of choices, a slider, a menu that opens at a place, and a small picture of a page.
import './editor.css';
import './builder.css';
import './panels.css';

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';

import { Icon, type IconName } from '@/components/icon';
import { Popover } from '@/components/popover';
import { PAPERS, type Design, type Doc } from '@/data/resume-doc';
import { useTheme } from '@/hooks/use-theme';

import { Sheet } from './sheet';

/** The app's colours for the scheme in use, for editor.css. */
export function useVars(): CSSProperties {
  const t = useTheme();
  return { '--ed-bg': t.background, '--ed-el': t.backgroundElement, '--ed-sel': t.backgroundSelected, '--ed-text': t.text, '--ed-soft': t.textSecondary, '--ed-line': t.line, '--ed-edge': t.edge, '--ed-raised': t.raised, '--ed-sunken': t.sunken, '--ed-lift': t.lift, '--ed-float': t.float, '--ed-accent': t.accent, '--ed-warn': t.warnText, '--ed-warn-bg': t.warnBg, '--ed-ok': t.okText, '--ed-ok-bg': t.okBg, '--ed-shadow': t.shadow } as CSSProperties;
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

export function IconBtn({ icon, label, onPress, disabled, on, size = 17 }: { icon: IconName; label: string; onPress?: () => void; disabled?: boolean; on?: boolean; size?: number }) {
  return <button type="button" className="ed-icon" title={label} aria-label={label} aria-pressed={on} disabled={disabled} onClick={onPress}><Icon name={icon} size={size} /></button>;
}
export function Btn({ children, icon, after, onPress, main, small, disabled, label, on }: { children: ReactNode; icon?: IconName; after?: IconName; onPress?: () => void; main?: boolean; small?: boolean; disabled?: boolean; label?: string; on?: boolean }) {
  const t = useTheme(), color = main || on ? t.background : undefined;
  return (
    <button type="button" className={`ed-btn${main ? ' is-main' : ''}${small ? ' is-small' : ''}${on ? ' is-on' : ''}`} onClick={onPress} disabled={disabled} aria-label={label} aria-pressed={on}>
      {icon && <Icon name={icon} size={small ? 13 : 15} color={color} />}<span>{children}</span>{after && <Icon name={after} size={13} color={color} />}
    </button>
  );
}
export function Switch({ on, onChange, children }: { on: boolean; onChange: (on: boolean) => void; children: ReactNode }) {
  return <button type="button" role="switch" aria-checked={on} className="ed-switch" onClick={() => onChange(!on)}><span>{children}</span><i /></button>;
}
export function Seg<V extends string>({ options, value, onChange, label }: { options: readonly { id: V; label: string }[]; value: V; onChange: (v: V) => void; label: string }) {
  return <div className="ed-seg" role="group" aria-label={label}>{options.map((o) => <button type="button" key={o.id} aria-pressed={o.id === value} onClick={() => onChange(o.id)}>{o.label}</button>)}</div>;
}
export function Slider({ label, value, range, unit, onChange }: { label: string; value: number; range: readonly [number, number, number]; unit: string; onChange: (v: number) => void }) {
  return <label className="ed-slider"><span>{label}<b>{value}{unit}</b></span><input type="range" min={range[0]} max={range[1]} step={range[2]} value={value} onChange={(e) => onChange(Number(e.target.value))} /></label>;
}
export function Part({ title, note, children, action }: { title?: string; note?: string; children: ReactNode; action?: ReactNode }) {
  return <section className="ed-part">{title && <header><h3>{title}</h3>{action}</header>}{note && <p className="ed-note">{note}</p>}{children}</section>;
}

const opened = new Set<string>(['Templates', 'Colour']);
/** A group that opens on a press, with what is chosen now beside its name. Which ones are open is kept while the app is. */
export function Fold({ title, now, warn, children }: { title: string; now: string; warn?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(() => opened.has(title));
  return (
    <section className="ed-fold">
      <h3><button type="button" aria-expanded={open} onClick={() => { if (open) opened.delete(title); else opened.add(title); setOpen(!open); }}><b>{title}</b><span className={warn ? 'is-warn' : undefined}>{now}</span><Icon name={open ? 'chevron-up' : 'chevron-down'} size={15} tone="soft" /></button></h3>
      {open && <div>{children}</div>}
    </section>
  );
}

/** Where a button stands in the window, for a menu that opens under it. */
export const rectOf = (el: Element) => { const b = el.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; };
export type Spot = ReturnType<typeof rectOf>;
/** A button that opens a menu under itself. */
export function Menu({ button, label, className = 'ed-btn', width = 230, children }: { button: ReactNode; label: string; className?: string; width?: number; children: (close: () => void) => ReactNode }) {
  const [at, setAt] = useState<Spot | null>(null);
  return (
    <>
      <button type="button" className={className} aria-label={label} title={label} aria-expanded={!!at} onClick={(e) => setAt(rectOf(e.currentTarget))}>{button}</button>
      <Popover at={at} onClose={() => setAt(null)} width={width}>{at ? children(() => setAt(null)) : null}</Popover>
    </>
  );
}

/** The first page of a resume, small, in any look. */
export function Thumb({ doc, design }: { doc: Doc; design?: Design }) {
  const [ref, width] = useWidth<HTMLSpanElement>(), paper = PAPERS[(design ?? doc.design).paper];
  const vars = { '--ed-ratio': `${paper.w} / ${paper.h}`, '--ed-scale': width / (paper.w * (96 / 25.4)), '--ed-w': `${paper.w}mm` } as CSSProperties;
  return <span className="ed-thumb" ref={ref} style={vars} aria-hidden inert>{width > 0 && <span className="ed-thumb-in"><Sheet doc={doc} design={design} thumb /></span>}</span>;
}
