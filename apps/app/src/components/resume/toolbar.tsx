// The small toolbar that floats over whatever is picked on the page: move it up or down, copy it, hide
// it, delete it, add to it, and for a section change how that one section looks. While the cursor is
// in text it also has bold, italic and link. It is drawn outside the page, so it never prints and
// never changes where the words fall.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { Icon, type IconName } from '@/components/icon';
import { KINDS, SPACINGS, TITLE_STYLES, bullet, canStep, duplicateEl, hideEl, item as newItem, linesAt, plain, removeEl, safeUrl, shapeOf, stepEl, traceDay, type Doc, type Sec, type SecStyle, type Sel } from '@/data/resume-doc';

import { Seg, Switch, useVars } from './parts';

type Change = (fn: (doc: Doc) => void, key?: string) => void;

/** How one section differs from the rest of the page: its title, its room, its column, its dates. */
export function StylePanel({ s, two, change }: { s: Sec; two: boolean; change: Change }) {
  const info = KINDS[s.kind], st = s.style ?? {};
  const find = (d: Doc) => d.sections.find((x) => x.id === s.id);
  const set = <K extends keyof SecStyle>(key: K, value: SecStyle[K]) => change((d) => { const x = find(d); if (x) x.style = { ...x.style, [key]: value }; }, `style:${s.id}:${key}`);
  const block = s.kind === 'divider' || s.kind === 'spacer';
  return (
    <div className="re-style">
      {info.variants && (
        <label className="re-field"><span>Drawn as</span>
          <Seg label="Drawn as" options={info.variants.map((v) => ({ id: v.id, label: v.label }))} value={s.variant ?? info.variants[0].id} onChange={(v) => change((d) => { const x = find(d); if (x) x.variant = v; })} />
        </label>
      )}
      {s.kind === 'spacer' && (
        <label className="re-slider"><span>Height</span><output>{s.size ?? 18} pt</output>
          <input type="range" min={4} max={120} step={2} value={s.size ?? 18} onChange={(e) => change((d) => { const x = find(d); if (x) x.size = Number(e.target.value); }, `size:${s.id}`)} />
        </label>
      )}
      {!block && (
        <label className="re-field"><span>Title</span>
          <span className="re-select-wrap">
            <select className="re-select" value={st.title ?? 'theme'} aria-label="How the title is drawn" onChange={(e) => set('title', e.target.value as SecStyle['title'])}>
              {TITLE_STYLES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
            <Icon name="chevron-down" size={14} tone="soft" />
          </span>
        </label>
      )}
      {two && (
        <label className="re-field"><span>Column</span>
          <Seg label="Column" options={[{ id: 'main', label: 'Main' }, { id: 'side', label: 'Side' }] as const} value={s.column} onChange={(v) => change((d) => { const x = find(d); if (x) x.column = v; })} />
        </label>
      )}
      <label className="re-field"><span>Room around it</span>
        <Seg label="Room around it" options={SPACINGS} value={st.space ?? 'normal'} onChange={(v) => set('space', v)} />
      </label>
      {info.items && <Switch on={st.dates !== false} onChange={(on) => set('dates', on)}>Show dates</Switch>}
      {!block && <Switch on={!!st.compact} onChange={(on) => set('compact', on)}>Compact: smaller text, closer lines</Switch>}
    </div>
  );
}

/** Where the cursor stands in a text box, counted in letters, so it can be found again. */
function offsets(el: HTMLElement): [number, number] | null {
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount || !el.contains(sel.anchorNode)) return null;
  const r = sel.getRangeAt(0), pre = document.createRange();
  pre.selectNodeContents(el);
  pre.setEnd(r.startContainer, r.startOffset);
  const start = pre.toString().length;
  return [start, start + r.toString().length];
}
function restore(el: HTMLElement, [start, end]: [number, number]) {
  const range = document.createRange();
  if (start === end) range.selectNodeContents(el);
  else {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let at = 0, node = walker.nextNode(), set = false;
    while (node) {
      const len = node.textContent?.length ?? 0;
      if (!set && start <= at + len) { range.setStart(node, start - at); set = true; }
      if (end <= at + len) { range.setEnd(node, end - at); break; }
      at += len;
      node = walker.nextNode();
    }
    if (!set) range.selectNodeContents(el);
  }
  el.focus();
  const sel = window.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(range);
}
const inLink = () => { const n = window.getSelection()?.anchorNode; return !!(n instanceof HTMLElement ? n : n?.parentElement)?.closest('a'); };

function B({ icon, label, onPress, off, on, danger }: { icon: IconName; label: string; onPress: () => void; off?: boolean; on?: boolean; danger?: boolean }) {
  // Pressing a tool must not take the cursor out of the text it works on.
  return <button type="button" className={`re-float-btn${on ? ' is-on' : ''}${danger ? ' is-danger' : ''}`} title={label} aria-label={label} aria-pressed={on} disabled={off} onMouseDown={(e) => e.preventDefault()} onClick={onPress}><Icon name={icon} size={14} color={danger ? '#c8372d' : undefined} /></button>;
}

type Props = { doc: Doc; sel: Sel | null; select: (sel: Sel | null) => void; change: Change; pull: (sectionId: string, itemId: string) => void; two: boolean; wantFocus: (id: string) => void };

export function Toolbar({ doc, sel, select, change, pull, two, wantFocus }: Props) {
  const vars = useVars();
  const bar = useRef<HTMLDivElement>(null);
  const [text, setText] = useState<{ id: string; bold: boolean; italic: boolean; linked: boolean } | null>(null);
  const [linking, setLinking] = useState<{ id: string; at: [number, number]; url: string } | null>(null);
  const [styling, setStyling] = useState(false);
  const id = sel ? sel.line ?? sel.item ?? sel.sec : null;

  // Follows the picked thing as the page scrolls, zooms and reflows.
  useLayoutEffect(() => {
    if (!id) return;
    let frame = 0, was = '';
    const place = () => {
      frame = requestAnimationFrame(place);
      const el = bar.current, stage = document.querySelector<HTMLElement>('.re-stage'), target = stage?.querySelector<HTMLElement>(`[data-el="${id}"]`);
      if (!el || !stage) return;
      let css = 'visibility:hidden';
      if (target) {
        const r = target.getBoundingClientRect(), s = stage.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
        if (r.bottom > s.top + 8 && r.top < s.bottom - 8) {
          const above = r.top - h - 8;
          const top = above >= s.top + 6 ? above : r.bottom + 8 + h <= s.bottom ? r.bottom + 8 : s.top + 6;
          const left = Math.max(s.left + 8, Math.min(r.left, s.right - w - 8));
          css = `left:${Math.round(left)}px;top:${Math.round(top)}px`;
        }
      }
      if (css !== was) { was = css; el.style.cssText = css; }
    };
    place();
    return () => cancelAnimationFrame(frame);
  }, [id]);

  // Whether the cursor is in text, and what that text is now.
  useEffect(() => {
    const see = () => {
      const el = document.activeElement;
      if (el instanceof HTMLElement && el.matches('.re-stage [data-rich]')) {
        setText({ id: el.dataset.editId ?? '', bold: document.queryCommandState('bold'), italic: document.queryCommandState('italic'), linked: inLink() });
      } else if (!(el instanceof HTMLElement && el.closest('.re-float'))) setText(null);
    };
    document.addEventListener('selectionchange', see);
    document.addEventListener('focusin', see);
    document.addEventListener('focusout', see);
    return () => { document.removeEventListener('selectionchange', see); document.removeEventListener('focusin', see); document.removeEventListener('focusout', see); };
  }, []);
  const [seenId, setSeenId] = useState(id);
  if (seenId !== id) { setSeenId(id); setStyling(false); setLinking(null); }

  if (!sel || !id || typeof document === 'undefined') return null;
  const head = sel.sec === 'header';
  const s = head ? undefined : doc.sections.find((x) => x.id === sel.sec);
  if (!head && !s) return null;
  const it = sel.item ? s?.items.find((x) => x.id === sel.item) : undefined;
  const line = sel.line ? linesAt(doc, sel.sec, sel.item)?.find((b) => b.id === sel.line) : undefined;
  const what = line ? 'line' : it ? 'item' : head ? 'header' : 'section';
  const name = line ? (head ? 'Contact line' : 'Line') : it ? plain(it.title) || 'Entry' : head ? 'Header' : plain(s?.title ?? '') || KINDS[s!.kind].title;
  const icon: IconName = line ? 'minus' : it ? 'file-text' : head ? 'user' : (KINDS[s!.kind].icon as IconName);
  const movable = what !== 'header';

  const edited = () => (text ? document.querySelector<HTMLElement>(`.re-stage [data-edit-id="${text.id}"]`) : null);
  const mark = (cmd: 'bold' | 'italic') => { const el = edited(); if (!el) return; document.execCommand(cmd); el.dispatchEvent(new Event('input', { bubbles: true })); };
  const link = () => {
    const el = edited();
    if (!el || !text) return;
    if (text.linked) { document.execCommand('unlink'); el.dispatchEvent(new Event('input', { bubbles: true })); return; }
    setStyling(false);
    setLinking({ id: text.id, at: offsets(el) ?? [0, 0], url: '' });
  };
  const applyLink = () => {
    if (!linking) return;
    const el = document.querySelector<HTMLElement>(`.re-stage [data-edit-id="${linking.id}"]`), url = safeUrl(linking.url);
    setLinking(null);
    if (!el || !url) return;
    restore(el, linking.at);
    document.execCommand('createLink', false, url);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const add = () => {
    if (head) { const b = bullet(); wantFocus(b.id); change((d) => { d.header.contact.push(b); }); return; }
    if (!s) return;
    if (it || (!KINDS[s.kind].items && shapeOf(s))) {
      const b = bullet(), shape = it ? 'lines' : shapeOf(s);
      wantFocus(shape === 'groups' || shape === 'facts' ? `${b.id}:l` : b.id);
      change((d) => { linesAt(d, s.id, it?.id)?.push(b); });
      select({ sec: s.id, item: it?.id, line: b.id });
    } else if (KINDS[s.kind].items) {
      const one = newItem({ bullets: [bullet()] });
      wantFocus(`${one.id}:t`);
      change((d) => { d.sections.find((x) => x.id === s.id)?.items.push(one); });
      select({ sec: s.id, item: one.id });
    }
  };
  const canAdd = head || (what === 'item') || (what === 'section' && !!s && (KINDS[s.kind].items || !!shapeOf(s)));
  const up = canStep(doc, sel, -1, two), down = canStep(doc, sel, 1, two);
  return createPortal(
    <div className="re-float" ref={bar} style={{ visibility: 'hidden' }}>
      <div className="re-float-in" style={vars} role="toolbar" aria-label={`Tools for ${name}`}>
        <span className="re-float-name"><Icon name={icon} size={12} tone="soft" /><span>{name}</span></span>
        {line?.from && <span className="re-float-from" title="Your own words, from your log"><Icon name="book-open" size={11} color="#0f8f86" />from your log, {traceDay(line.from.date)}</span>}
        {movable && <>
          <i className="re-float-rule" />
          <B icon="arrow-up" label="Move up" off={!up} onPress={() => change((d) => stepEl(d, sel, -1, two))} />
          <B icon="arrow-down" label="Move down" off={!down} onPress={() => change((d) => stepEl(d, sel, 1, two))} />
          <B icon="copy" label="Duplicate" onPress={() => { let next = sel; change((d) => { next = duplicateEl(d, sel); }); select(next); }} />
          <B icon="eye-off" label="Hide. Show it again from the outline." onPress={() => { change((d) => hideEl(d, sel)); select(line || it ? { sec: sel.sec } : null); }} />
          <B icon="trash-2" danger label="Delete" onPress={() => { change((d) => removeEl(d, sel)); select(line ? { sec: sel.sec, item: sel.item } : it ? { sec: sel.sec } : null); }} />
        </>}
        {(canAdd || what === 'section') && <i className="re-float-rule" />}
        {canAdd && <B icon="plus" label={head ? 'Add a contact line' : what === 'item' ? 'Add a line' : s && KINDS[s.kind].items ? 'Add one' : 'Add a line'} onPress={add} />}
        {what === 'item' && s && it && <B icon="book-open" label="Pull lines from your log" onPress={() => pull(s.id, it.id)} />}
        {what === 'section' && s && <B icon="sliders" label="Style this section" on={styling} onPress={() => { setLinking(null); setStyling((x) => !x); }} />}
        {text && <>
          <i className="re-float-rule" />
          <B icon="bold" label="Bold" on={text.bold} onPress={() => mark('bold')} />
          <B icon="italic" label="Italic" on={text.italic} onPress={() => mark('italic')} />
          <B icon="link" label={text.linked ? 'Remove the link' : 'Make it a link'} on={text.linked || !!linking} onPress={link} />
        </>}
      </div>
      {linking && (
        <form className="re-float-in re-float-more" style={vars} onSubmit={(e) => { e.preventDefault(); applyLink(); }}>
          <Icon name="link" size={13} tone="soft" />
          <input autoFocus className="re-float-input" value={linking.url} placeholder="Paste or type an address" aria-label="Address for the link" onChange={(e) => setLinking({ ...linking, url: e.target.value })} onKeyDown={(e) => { if (e.key === 'Escape') setLinking(null); }} />
          <button type="submit" className="re-btn is-small is-main" disabled={!safeUrl(linking.url)}>Link</button>
        </form>
      )}
      {styling && what === 'section' && s && <div className="re-float-in re-float-more is-panel" style={vars}><StylePanel s={s} two={two} change={change} /></div>}
    </div>,
    document.body,
  );
}
