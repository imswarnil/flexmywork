// What floats over the page while it is edited, and is never part of it: the handle of whatever the
// pointer is on, the plus between two sections, the two buttons of a job (a new line, lines from your
// log), a quiet note on the line being written, and bold, italic and link for picked words. All of it is
// placed by looking at where things stand on the page.
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

import { Icon } from '@/components/icon';
import { Popover } from '@/components/popover';
import { enough } from '@/components/writer/improve';
import { ImprovePanel } from '@/components/writer/improve-panel';
import type { Advice } from '@/data/resume-advice';
import { KINDS, bullet, isBlock, linesAt, moveBullet, moveItem, moveSection, placeSection, plain, safeUrl, type Column, type Doc, type SectionKind, type Sel, type Source } from '@/data/resume-doc';
import { layoutOf } from '@/data/resume-layout';
import { makeWidget, type Widget } from '@/data/resume-widgets';
import { closedTo, linesToImprove, wordsOfResume } from '@/data/resume-fit';
import { useWriter } from '@/data/writer';

import { ElMenu } from './el-menu';
import { FigurePicks } from './figure-picks';
import { JobLines } from './job-lines';
import { setLine, setSummary } from './suggest';
import { rectOf, type Spot } from './parts';
import { flushEdits, type SheetEdit } from './sheet';
import { keyMove, startDrag, type Move } from './sortable';
import { WidgetMenu } from './widgets';

type Box = { top: number; left: number; width: number; height: number };
type Over = Box & { kind: 'sec' | 'item' | 'line'; id: string; group: string };
type Gap = { y: number; left: number; width: number; column: Column | null; before: string | null };

const Dots = () => <svg width="10" height="16" viewBox="0 0 10 16" fill="currentColor" aria-hidden="true">{[2, 8, 14].map((y) => <g key={y}><circle cx="2" cy={y} r="1.5" /><circle cx="8" cy={y} r="1.5" /></g>)}</svg>;
/** Where an element stands on the page, and the element of one thing on it. */
const placeOn = (page: HTMLElement, el: Element): Box => { const p = page.getBoundingClientRect(), b = el.getBoundingClientRect(); return { top: b.top - p.top, left: b.left - p.left, width: b.width, height: b.height }; };
const findOn = (page: HTMLElement | null, id?: string | null) => (id ? page?.querySelector<HTMLElement>(`[data-el="${id}"]`) ?? null : null);
const kindOf = (el: HTMLElement): Over['kind'] => (el.dataset.line ? 'line' : el.dataset.item ? 'item' : 'sec');

/** Where the cursor goes in a section that was just made. */
export const firstPlace = (s: { id: string; text: string; items: { id: string }[]; bullets: { id: string }[]; kind: SectionKind }) => (s.items[0] ? `${s.items[0].id}:t` : KINDS[s.kind].text ? `${s.id}:x` : s.bullets[0]?.id ?? `${s.id}:t`);

export function Overlay({ paper, canvas, doc, source, edit, advice, gone, openLog, logCount }: { gone: (what: string) => void; paper: RefObject<HTMLDivElement | null>; canvas: RefObject<HTMLDivElement | null>; doc: Doc; source: Source; edit: SheetEdit; advice: Map<string, Advice[]>; openLog: (sec: string, item: string) => void; logCount: (item: string) => number }) {
  const [over, setOver] = useState<Over | null>(null), [gap, setGap] = useState<Gap | null>(null), [here, setHere] = useState<{ sec: Box | null; item: Box | null; line: Box | null }>({ sec: null, item: null, line: null });
  const [menu, setMenu] = useState<{ at: Spot; of: Over } | null>(null), [adding, setAdding] = useState<{ at: Spot; gap: Gap } | null>(null), [tips, setTips] = useState<Spot | null>(null), [job, setJob] = useState<Sel | null>(null), [figures, setFigures] = useState<{ at: Spot; sec: string } | null>(null), [better, setBetter] = useState<{ at: Spot; of: Sel } | null>(null);
  const { on: writing } = useWriter();
  const layout = layoutOf(doc.design), two = layout.two, { change, sel, select, wantFocus } = edit;
  const busy = useRef(false);
  useEffect(() => { busy.current = !!menu || !!adding; }, [menu, adding]);

  // What the pointer is on. In the side margins it is whatever stands level with it, so the way to the handle is open.
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const move = (e: PointerEvent) => {
      if (busy.current || e.buttons || !paper.current || (e.target as Element).closest?.('.ov-hold')) return;
      const p = paper.current.getBoundingClientRect();
      if (e.clientX < p.left - 60 || e.clientX > p.right + 60 || e.clientY < p.top || e.clientY > p.bottom) { setOver(null); setGap(null); return; }
      const x = Math.max(p.left + 90, Math.min(p.right - 90, e.clientX));
      const hit = document.elementsFromPoint(x, e.clientY).find((n) => paper.current!.contains(n) && !n.closest('.ov')) as HTMLElement | undefined;
      const list = hit?.closest<HTMLElement>('[data-flow]');
      const secs = list ? Array.from(list.querySelectorAll<HTMLElement>('.rz-sec')) : [];
      const at = secs.findIndex((s, i) => { const top = s.getBoundingClientRect().top, prev = secs[i - 1]?.getBoundingClientRect().bottom ?? top - 14; return e.clientY > prev - 3 && e.clientY < top + 3; });
      const last = secs[secs.length - 1]?.getBoundingClientRect();
      if (list && (at >= 0 || (last && e.clientY > last.bottom - 2 && e.clientY < last.bottom + 34))) {
        const b = placeOn(paper.current!, list), top = at >= 0 ? secs[at].getBoundingClientRect().top : last!.bottom + 26, prev = at > 0 ? secs[at - 1].getBoundingClientRect().bottom : at === 0 ? top - 14 : last!.bottom;
        setGap({ y: (top + prev) / 2 - p.top, left: b.left, width: b.width, column: two ? (list.dataset.sortList as Column) : null, before: at >= 0 ? secs[at].dataset.sec ?? null : null });
      } else setGap(null);
      const on = hit?.closest<HTMLElement>('[data-el]');
      setOver(on && !hit?.closest('.rz-header') ? { ...placeOn(paper.current!, on), kind: kindOf(on), id: on.dataset.el!, group: on.dataset.sortGroup! } : null);
    };
    const out = () => { if (!busy.current) { setOver(null); setGap(null); } };
    el.addEventListener('pointermove', move); el.addEventListener('pointerleave', out);
    return () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', out); };
  }, [canvas, paper, two]);

  // After every draw: where the picked job and line stand now, and the one under the pointer.
  useLayoutEffect(() => {
    const fresh = () => {
      const sec = sel && !sel.item ? findOn(paper.current, sel.sec) : null, item = findOn(paper.current, sel?.item), line = findOn(paper.current, sel?.line), next = { sec: sec && placeOn(paper.current!, sec), item: item && placeOn(paper.current!, item), line: line && placeOn(paper.current!, line) };
      setHere((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
      setOver((was) => { if (!was) return was; const el = findOn(paper.current, was.id); if (!el) return null; const b = placeOn(paper.current!, el); return b.top === was.top && b.height === was.height && b.left === was.left ? was : { ...was, ...b }; });
    };
    fresh();
    const watch = new ResizeObserver(fresh);
    if (paper.current) watch.observe(paper.current);
    return () => watch.disconnect();
  }, [doc, sel, paper]);

  const moving: Move = (id, list, before) => change((d) => {
    const kind = over?.kind;
    if (kind === 'sec') moveSection(d, id, list === 'main' || list === 'side' ? list : null, before);
    else if (kind === 'item') moveItem(d, id, list, before);
    else { const [s, i] = list.split('|'); moveBullet(d, id, s, i || null, before); }
  });
  const selOf = (o: Over): Sel => { const el = findOn(paper.current, o.id), sec = el?.closest<HTMLElement>('[data-sec]')?.dataset.sec ?? o.id, item = el?.closest<HTMLElement>('[data-item]')?.dataset.item; return o.kind === 'sec' ? { sec: o.id } : o.kind === 'item' ? { sec, item: o.id } : { sec, item, line: o.id }; };
  const add = (w: Widget) => { if (!adding) return; const s = makeWidget(w, doc, source); if (!isBlock(s.kind)) wantFocus(firstPlace(s)); change((d) => placeSection(d, s, adding.gap.column, adding.gap.before)); select({ sec: s.id }); setAdding(null); setGap(null); };
  const newLine = () => { if (!sel?.item) return; const b = bullet(); wantFocus(b.id); change((d) => { linesAt(d, sel.sec, sel.item)?.push(b); }); };

  const lineAt = (at: Sel) => linesAt(doc, at.sec, at.item)?.find((b) => b.id === at.line), wordsAt = (at: Sel) => lineAt(at)?.text ?? '';
  /** Whose line it is, so that nothing of a confidential company is sent. */
  const refOf = (at: Sel) => { const ref = doc.sections.find((s) => s.id === at.sec)?.items.find((i) => i.id === at.item)?.ref; return ref && { [ref.kind === 'company' ? 'companyId' : 'projectId']: ref.id }; };
  const canBetter = writing && !!sel?.line && enough(plain(wordsAt(sel)));
  // "Improve" stands at the top right of the line or summary under the pointer, else of the line being written
  const overOf = over && over.kind !== 'item' ? selOf(over) : null, onSummary = over?.kind === 'sec' && doc.sections.find((s) => s.id === over.id)?.kind === 'summary';
  const feather = !writing ? null : over && (onSummary || (over.kind === 'line' && overOf && enough(plain(wordsAt(overOf))))) ? { of: overOf!, top: over.top, left: over.left + over.width } : canBetter && here.line ? { of: sel!, top: here.line.top, left: here.line.left + here.line.width } : null;
  const name = over ? { sec: 'section', item: 'entry', line: 'line' }[over.kind] : '';
  const mine = sel?.line ? advice.get(sel.line) ?? [] : [], item = sel?.item ? doc.sections.find((s) => s.id === sel.sec)?.items.find((i) => i.id === sel.item) : undefined;
  const works = sel ? ['experience', 'projects', 'side', 'opensource', 'volunteering'].includes(doc.sections.find((s) => s.id === sel.sec)?.kind ?? '') : false, n = item ? logCount(item.id) : 0;
  const results = !!sel && doc.sections.find((s) => s.id === sel.sec)?.kind === 'achievements';
  const pageW = paper.current?.offsetWidth ?? 0, close = here.item && here.line && Math.abs(here.line.top - here.item.top) < 78;
  return (
    <div className="ov">
      {gap && !document.body.classList.contains('is-sorting') && (
        <div className="ov-gap ov-hold" style={{ top: gap.y, left: gap.left, width: gap.width }}>
          <button type="button" aria-label="Add a section here" title="Add a section here" onClick={(e) => setAdding({ at: rectOf(e.currentTarget), gap })}><Icon name="plus" size={14} color="#fff" /></button>
        </div>
      )}
      {over && (
        <button type="button" className={`ov-grip ov-hold is-${over.kind}`} style={{ top: over.top + (over.kind === 'line' ? -3 : over.kind === 'sec' ? 0 : -2), left: over.left - 28 }} aria-label={`Move this ${name}. Drag it, use the arrow keys, or press for more.`} title={`Drag to move this ${name}. Press for more.`}
          onPointerDown={(e) => { flushEdits(); startDrag(e, over.group, moving, findOn(paper.current, over.id)); }} onKeyDown={(e) => keyMove(e, over.group, moving, over.kind === 'sec' && two, findOn(paper.current, over.id))}
          onClick={(e) => setMenu({ at: rectOf(e.currentTarget), of: over })}><Dots /></button>
      )}
      {here.item && works && (
        <div className="ov-side ov-hold" style={{ top: here.item.top - 4, left: pageW + 10 }}>
          <button type="button" title="Add a line" aria-label="Add a line" onMouseDown={(e) => e.preventDefault()} onClick={newLine}><Icon name="plus" size={16} /></button>
          <button type="button" title={n ? `${n} more in your log for this one` : 'Lines from your log'} aria-label={`Lines from your log${n ? `, ${n} for this one` : ''}`} onClick={() => openLog(sel!.sec, sel!.item!)}><Icon name="book-open" size={15} />{n > 0 && <b>{n > 9 ? '9+' : n}</b>}</button>
          {writing && linesToImprove(item).length > 0 && <button type="button" title="Improve these lines" aria-label="Improve these lines" onMouseDown={(e) => e.preventDefault()} onClick={() => { flushEdits(); setJob({ sec: sel!.sec, item: sel!.item }); }}><Icon name="feather" size={15} color="#ff5a1f" /></button>}
        </div>
      )}
      {here.sec && results && (
        <div className="ov-side ov-hold" style={{ top: here.sec.top, left: pageW + 10 }}>
          <button type="button" title="Numbers you wrote" aria-label="Numbers you wrote" onMouseDown={(e) => e.preventDefault()} onClick={(e) => { const at = rectOf(e.currentTarget); flushEdits(); setFigures({ at, sec: sel!.sec }); }}><Icon name="hash" size={15} /></button>
        </div>
      )}
      {feather && (
        <button type="button" className="ov-better ov-hold" style={{ top: feather.top - 4, left: feather.left + 4 }} title={feather.of.line ? 'Improve this line' : 'Write it from my resume'} aria-label={feather.of.line ? 'Improve this line' : 'Write the summary from my resume'} onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => { const at = rectOf(e.currentTarget); flushEdits(); setBetter({ at, of: feather.of }); }}><Icon name="feather" size={14} color="#ff5a1f" /></button>
      )}
      {here.line && mine.length > 0 && (
        <button type="button" className="ov-tip ov-hold" style={{ top: here.line.top - 3, left: pageW + (close ? 50 : 10) }} title={mine.map((a) => a.say).join('. ')} aria-label={`${mine.length} ${mine.length === 1 ? 'suggestion' : 'suggestions'} for this line`} onMouseDown={(e) => e.preventDefault()} onClick={(e) => setTips(rectOf(e.currentTarget))}>{mine.length}</button>
      )}
      <Popover at={tips} onClose={() => setTips(null)} width={300}>
        <div className="ov-tips">{mine.map((a) => <div key={a.id}><b>{a.say}</b><span>{a.how}</span>{a.fix && <button type="button" className="ed-btn is-small" onClick={() => { const s = sel!; change((d) => { const l = linesAt(d, s.sec, s.item)?.find((b) => b.id === s.line); if (l) l.text = a.fix!; }); setTips(null); }}>Take it out</button>}</div>)}</div>
      </Popover>
      <Popover at={adding?.at ?? null} onClose={() => { setAdding(null); setGap(null); }} width={270}><WidgetMenu pick={add} /></Popover>
      <Popover at={menu?.at ?? null} onClose={() => setMenu(null)} width={250}>{menu && <ElMenu doc={doc} of={selOf(menu.of)} act={{ change, gone, improve: writing ? () => { const of = selOf(menu.of); if (menu.of.kind === 'item') setJob(of); else setBetter({ at: menu.at, of }); } : undefined }} close={() => { setMenu(null); setOver(null); }} />}</Popover>
      <Popover at={better?.at ?? null} onClose={() => setBetter(null)} width={400}>{better && <ImprovePanel key={better.of.line ?? 'summary'} task={better.of.line ? 'line' : 'summary'} text={better.of.line ? plain(wordsAt(better.of)) : wordsOfResume(doc, closedTo(source))} body={better.of.line ? { id: lineAt(better.of)?.from?.id, ...refOf(better.of) } : { role: doc.job?.title || plain(doc.header.title ?? '') }}
        onUse={(text) => change((d) => { if (better.of.line) setLine(d, better.of.line, text); else setSummary(d, text); })} close={() => setBetter(null)} />}</Popover>
      <Popover at={figures?.at ?? null} onClose={() => setFigures(null)} width={360}>{figures && <FigurePicks doc={doc} source={source} sec={figures.sec} put={(add, place) => { setFigures(null); setTimeout(() => { wantFocus(place); change(add); }, 60); }} />}</Popover>
      {job && <JobLines doc={doc} at={job} change={change} close={() => setJob(null)} />}
      <Format paper={paper} />
    </div>
  );
}

/** Bold, italic and link over the picked words. */
function Format({ paper }: { paper: RefObject<HTMLDivElement | null> }) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null), [link, setLink] = useState<{ url: string; range: Range; box: HTMLElement } | null>(null);
  const linking = useRef(false);
  useEffect(() => { linking.current = !!link; }, [link]);
  useEffect(() => {
    const look = () => {
      if (linking.current) return;
      const s = window.getSelection(), box = s?.anchorNode?.parentElement?.closest<HTMLElement>('[data-rich]');
      if (!s || s.isCollapsed || !box || !paper.current?.contains(box) || !box.contains(s.focusNode) || !paper.current.contains(document.activeElement)) { setAt(null); return; }
      const r = s.getRangeAt(0).getBoundingClientRect(), p = paper.current.getBoundingClientRect();
      setAt({ x: r.left + r.width / 2 - p.left, y: r.top - p.top });
    };
    // Pressing something outside the page ends it; a page that changes its size moves it.
    const away = (e: FocusEvent) => { if (!linking.current && !paper.current?.contains(e.target as Node)) setAt(null); };
    const size = new ResizeObserver(look);
    if (paper.current) size.observe(paper.current);
    document.addEventListener('selectionchange', look); document.addEventListener('focusin', away);
    return () => { size.disconnect(); document.removeEventListener('selectionchange', look); document.removeEventListener('focusin', away); };
  }, [paper]);
  if (!at) return null;
  const mark = (cmd: 'bold' | 'italic') => { document.execCommand(cmd); };
  const open = () => { const s = window.getSelection(), box = s?.anchorNode?.parentElement?.closest<HTMLElement>('[data-rich]'); if (s?.rangeCount && box) setLink({ url: '', range: s.getRangeAt(0).cloneRange(), box }); };
  const apply = () => {
    if (!link) return;
    const url = safeUrl(link.url), s = window.getSelection();
    setLink(null); setAt(null);
    if (!url) return;
    link.box.focus({ preventScroll: true }); s?.removeAllRanges(); s?.addRange(link.range);
    document.execCommand('createLink', false, url);
  };
  return (
    <div className="ov-format ov-hold" style={{ left: at.x, top: at.y }} role="toolbar" aria-label="Words">
      {link ? <form onSubmit={(e) => { e.preventDefault(); apply(); }}><input autoFocus value={link.url} placeholder={`Address for "${plain(link.range.toString()).slice(0, 18)}"`} aria-label="Address of the link" onChange={(e) => setLink({ ...link, url: e.target.value })} onKeyDown={(e) => { if (e.key === 'Escape') { setLink(null); setAt(null); } }} /><button type="submit" aria-label="Set the link"><Icon name="check" size={14} color="#fff" /></button></form> : <>
        <button type="button" aria-label="Bold" onMouseDown={(e) => { e.preventDefault(); mark('bold'); }}><Icon name="bold" size={14} color="#fff" /></button>
        <button type="button" aria-label="Italic" onMouseDown={(e) => { e.preventDefault(); mark('italic'); }}><Icon name="italic" size={14} color="#fff" /></button>
        <button type="button" aria-label="Link" onMouseDown={(e) => { e.preventDefault(); open(); }}><Icon name="link" size={14} color="#fff" /></button>
      </>}
    </div>
  );
}
