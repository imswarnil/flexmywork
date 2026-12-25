// The resume as an A4 sheet, and the place where it is edited. Every piece of text on the sheet is
// an `Editable`: click it and type. The part you are on gets a small bar of controls above it
// (move, add, pull from the log, remove). Five templates lay the same content out differently.
// Without `edit` the sheet is plain text, which is what gets printed.
import { useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type TextStyle, type ViewStyle } from 'react-native';

import { Editable, data } from '@/components/editable';
import { Drop, MenuItem, MenuLabel } from '@/components/popover';
import { Pill, Row, T } from '@/components/ui';
import { Brand, Fonts } from '@/constants/theme';
import { KIND, LOG_SKILLS, PROJECT_INFO, SECTION_TYPES, companyOf, shortDay, type Entry, type RItem, type RLine, type RSection, type ResumeDoc, type SectionType } from '@/data/sample';

export const TEMPLATES = [
  { id: 'Simple', note: 'One column, clear headings', font: 'Sans' },
  { id: 'Sidebar', note: 'Two columns, skills at the side', font: 'Sans' },
  { id: 'Compact', note: 'Dense, headings in the margin', font: 'Sans' },
  { id: 'Modern', note: 'A band of colour on top', font: 'Rounded' },
  { id: 'Classic', note: 'Centred and serif', font: 'Serif' },
] as const;
export type TemplateId = (typeof TEMPLATES)[number]['id'];
export const FONTS = ['Sans', 'Serif', 'Rounded', 'Mono'] as const;
export const SPACINGS = ['Tight', 'Normal', 'Roomy'] as const;
export const MARGINS = ['Narrow', 'Normal', 'Wide'] as const;
export type Design = { template: TemplateId; accent: string; font: (typeof FONTS)[number]; size: number; spacing: (typeof SPACINGS)[number]; margin: (typeof MARGINS)[number]; sources: boolean };
/** A4 at 96 dots per inch. */
export const A4 = { w: 794, h: 1123 };

/** What is selected on the sheet: a section, an item in it (a job), or one line. `head` is the top of the page. */
export type Active = { sec: string; item?: string; line?: string } | null;
export type Edit = { active: Active; setActive: (a: Active) => void; setDoc: (doc: ResumeDoc, key?: string) => void; fresh: string | null; setFresh: (id: string | null) => void; entries: Entry[]; zoom: number };

const INK = '#14161a';
const SOFT = '#5d616b';
const RULE = '#d9d5ca';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

let seq = 0;
export const uid = (prefix: string) => `${prefix}${Date.now().toString(36)}${seq++}`;
export const shapeOf = (type: SectionType) => (type === 'Summary' || type === 'Custom text' ? 'text' : type === 'Experience' || type === 'Projects' || type === 'Education' ? 'items' : type === 'Skills' ? 'tags' : 'lines');
export const newItem = (): RItem => ({ id: uid('i'), title: '', org: '', place: '', start: '', end: '', lines: [{ id: uid('l'), text: '' }] });
export const newSection = (type: SectionType): RSection => {
  const shape = shapeOf(type);
  return { id: uid('s'), type, title: type === 'Custom text' ? 'New section' : type, text: '', items: shape === 'items' ? [newItem()] : [], lines: shape === 'tags' || shape === 'lines' ? [{ id: uid('l'), text: '' }] : [] };
};
export const dates = (item: RItem) => [item.start, item.end].filter(Boolean).join(' to ');
const WORDS: Record<SectionType, { item: string; title: string; org: string; line: string }> = {
  Summary: { item: '', title: '', org: '', line: 'Two or three lines on what you do best.' },
  'Custom text': { item: '', title: '', org: '', line: 'Write anything here.' },
  Experience: { item: 'job', title: 'Job title', org: 'Company', line: 'What you did, and what it changed' },
  Projects: { item: 'project', title: 'Project name', org: 'Link or company', line: 'What it is, in a line' },
  Education: { item: 'degree', title: 'Degree and subject', org: 'School or university', line: 'A detail worth adding' },
  Skills: { item: 'skill', title: '', org: '', line: 'Skill' },
  Certifications: { item: 'line', title: '', org: '', line: 'Certification, who gave it, year' },
  Achievements: { item: 'line', title: '', org: '', line: 'Something you are proud of' },
};
const move = <X,>(list: X[], i: number, by: number) => {
  const to = i + by;
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  [next[i], next[to]] = [next[to], next[i]];
  return next;
};
const fontOf = (font: Design['font']) => (font === 'Serif' ? Fonts?.serif : font === 'Rounded' ? Fonts?.rounded : font === 'Mono' ? Fonts?.mono : Fonts?.sans);

/** Month and year as two small grids. Tap the chosen month again for a year on its own. */
function DatePick({ value, onChange, end }: { value: string; onChange: (v: string) => void; end?: boolean }) {
  const now = new Date().getFullYear();
  const [m, y] = value === 'Present' || !value ? ['', ''] : value.includes('/') ? value.split('/') : ['', value];
  const [last, setLast] = useState(y ? Math.min(now + 1, Number(y) + 5) : now + 1);
  const join = (month: string, year: string) => (month ? `${month}/${year}` : year);
  return (
    <View style={styles.pick}>
      {end && <Row><Pill selected={value === 'Present'} dot={Brand.teal} onPress={() => onChange('Present')}>Present, I still work here</Pill></Row>}
      <MenuLabel>Month</MenuLabel>
      <View style={styles.grid}>
        {MONTHS.map((name, i) => {
          const mm = `${i + 1}`.padStart(2, '0');
          return <Pill key={name} selected={m === mm} onPress={() => onChange(join(m === mm ? '' : mm, y || `${now}`))}>{name}</Pill>;
        })}
      </View>
      <Row style={styles.between}><MenuLabel>Year</MenuLabel><Row><Pill onPress={() => setLast(last - 12)}>◂ earlier</Pill>{last < now + 1 && <Pill onPress={() => setLast(Math.min(now + 1, last + 12))}>later ▸</Pill>}</Row></Row>
      <View style={styles.grid}>
        {Array.from({ length: 12 }, (_, i) => `${last - 11 + i}`).map((year) => <Pill key={year} selected={y === year} onPress={() => onChange(join(m, year))}>{year}</Pill>)}
      </View>
      <Row><Pill onPress={() => onChange('')}>No date</Pill></Row>
    </View>
  );
}

/** The small bar of controls above the part you are on. It keeps its size when the page is zoomed. */
function Bar({ children, zoom, left }: { children: ReactNode; zoom: number; left?: boolean }) {
  return <View style={[styles.bar, left ? styles.barLeft : styles.barRight, Platform.OS === 'web' && ({ zoom: 1 / zoom } as object)]} {...data({ noprint: '1' })}>{children}</View>;
}
function Tool({ children, onPress, danger, hint }: { children: ReactNode; onPress: () => void; danger?: boolean; hint?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={hint} style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.tool, (pressed || hovered) && styles.toolOn]}>
      <Text style={[styles.toolText, danger && styles.danger]}>{children}</Text>
    </Pressable>
  );
}
const toolLabel = (text: string) => <Text style={styles.toolText}>{text} ▾</Text>;

type Kind = 'bullet' | 'stack' | 'inline' | 'chip';
type Lines = { sec: string; item?: string; lines: RLine[]; set: (lines: RLine[], key?: string) => void; kind: Kind; style: TextStyle; placeholder: string; word: string; onDark?: boolean; pick?: (e: Entry) => boolean };

export function ResumeSheet({ doc, design, edit }: { doc: ResumeDoc; design: Design; edit?: Edit }) {
  const [ratio, setRatio] = useState(A4.h / A4.w);
  const readOnly = !edit;
  const active = edit?.active ?? null;
  const zoom = edit?.zoom ?? 1;
  const setActive = (a: Active) => edit?.setActive(a);
  const setDoc = (next: ResumeDoc, key?: string) => edit?.setDoc(next, key);
  const entries = edit?.entries ?? [];

  const { template: tpl, accent } = design;
  const sp = { Tight: 0.7, Normal: 1, Roomy: 1.35 }[design.spacing] * (tpl === 'Compact' ? 0.82 : 1);
  const pad = { Narrow: 36, Normal: 54, Wide: 74 }[design.margin];
  const fs = (design.size * 4) / 3;
  const family = fontOf(design.font);
  const text = (scale: number, more: TextStyle = {}): TextStyle => ({ color: INK, fontFamily: family, fontSize: fs * scale, lineHeight: Math.round(fs * scale * (scale > 1.5 ? 1.16 : 1.42)), ...more });
  const base = text(1);
  const soft = text(1, { color: SOFT });
  const strong = text(1, { fontWeight: '700' });
  const small = text(0.92, { color: SOFT });
  const center: TextStyle = tpl === 'Classic' ? { textAlign: 'center' } : {};

  const upSec = (id: string, fn: (s: RSection) => RSection, key?: string) => setDoc({ ...doc, sections: doc.sections.map((s) => (s.id === id ? fn(s) : s)) }, key);
  const upItem = (sid: string, iid: string, fn: (i: RItem) => RItem, key?: string) => upSec(sid, (s) => ({ ...s, items: s.items.map((i) => (i.id === iid ? fn(i) : i)) }), key);
  const used = new Set(doc.sections.flatMap((s) => [...s.lines, ...s.items.flatMap((i) => i.lines)]).map((l) => l.from).filter(Boolean));
  const day = (id?: string) => { const e = entries.find((x) => x.id === id); return e ? shortDay(e.daysAgo) : ''; };

  /** A menu of log entries. Private entries are never offered. */
  const logMenu = (close: () => void, choose: (e: Entry) => void, pick?: (e: Entry) => boolean) => {
    const open = entries.filter((e) => !e.sensitive);
    const near = pick ? open.filter(pick) : [];
    const list = near.length ? near : open;
    return (
      <>
        <MenuLabel>{near.length ? 'Entries from your log that fit here' : 'Entries from your log'}</MenuLabel>
        {list.map((e) => <MenuItem key={e.id} note={`${KIND[e.kind].label} · ${shortDay(e.daysAgo)} · ${e.project ?? 'no project'}${used.has(e.id) ? ' · already on the page' : ''}`} onPress={() => { choose(e); close(); }}>{e.text}</MenuItem>)}
        {list.length === 0 && <T size="sm" tone="soft" style={styles.none}>Your log is empty. Write an entry first.</T>}
      </>
    );
  };

  // ---- Lines: bullets, skills, contact details ----
  const renderLines = (c: Lines) => {
    const shown = readOnly ? c.lines.filter((l) => l.text.trim()) : c.lines;
    const add = (after: number, line: Partial<RLine> = {}) => {
      const id = uid('l');
      const next = [...c.lines];
      next.splice(after + 1, 0, { id, text: '', ...line });
      c.set(next);
      edit?.setFresh(id);
      setActive({ sec: c.sec, item: c.item, line: id });
    };
    const remove = (id: string) => { c.set(c.lines.filter((l) => l.id !== id)); setActive(c.item ? { sec: c.sec, item: c.item } : { sec: c.sec }); };
    const flat = c.kind === 'inline' || c.kind === 'chip';
    return shown.map((l, i) => {
      const at = c.lines.indexOf(l);
      const on = !readOnly && active?.sec === c.sec && active.item === c.item && active.line === l.id;
      const input = (
        <Editable value={l.text} placeholder={c.placeholder} style={c.style} multiline={!flat} box={flat ? undefined : styles.flex} readOnly={readOnly} onDark={c.onDark} autoFocus={edit?.fresh === l.id}
          onChange={(value) => c.set(c.lines.map((x) => (x.id === l.id ? { ...x, text: value } : x)), `t:${l.id}`)}
          onFocus={() => setActive({ sec: c.sec, item: c.item, line: l.id })} onEnter={() => add(at)} onEmptyBack={c.lines.length > 1 || c.kind !== 'bullet' ? () => remove(l.id) : undefined} />
      );
      const bar = on && (
        <Bar zoom={zoom} left={flat}>
          {l.from && day(l.from) ? <Text style={styles.source}>✎ from your entry of {day(l.from)}</Text> : null}
          <Tool hint="Move up" onPress={() => c.set(move(c.lines, at, -1))}>{flat ? '←' : '↑'}</Tool>
          <Tool hint="Move down" onPress={() => c.set(move(c.lines, at, 1))}>{flat ? '→' : '↓'}</Tool>
          <Tool onPress={() => add(at)}>+ {c.word}</Tool>
          {c.kind === 'bullet' && <Drop bare width={380} style={styles.tool} label={toolLabel('From log')} menu={(close) => logMenu(close, (e) => c.set(c.lines.map((x) => (x.id === l.id ? { ...x, text: e.text, from: e.id } : x))), c.pick)} />}
          <Tool danger onPress={() => remove(l.id)}>Remove</Tool>
        </Bar>
      );
      const mark = !readOnly && design.sources && l.from ? <Text style={styles.mark} {...data({ noprint: '1' })}>✎</Text> : null;
      if (c.kind === 'bullet') return <View key={l.id} style={styles.bullet}><Text style={[c.style, { color: accent }]}>•</Text>{input}{mark}{bar}</View>;
      if (c.kind === 'chip') return <View key={l.id} style={[styles.chip, { borderColor: `${accent}66`, borderRadius: tpl === 'Modern' ? 999 : 4 }]}>{input}{bar}</View>;
      if (c.kind === 'inline') return <View key={l.id} style={styles.inline}>{input}{i < shown.length - 1 && <Text style={[c.style, styles.sep]}>·</Text>}{bar}</View>;
      return <View key={l.id}>{input}{bar}</View>;
    });
  };

  // ---- The top of the page: name, title, contact ----
  const headOn = !readOnly && active?.sec === 'head' && !active.line;
  const name = (style: TextStyle, onDark?: boolean) => <Editable value={doc.name} placeholder="Your name" style={style} readOnly={readOnly} onDark={onDark} onChange={(v) => setDoc({ ...doc, name: v }, 't:name')} onFocus={() => setActive({ sec: 'head' })} />;
  const role = (style: TextStyle, onDark?: boolean) => <Editable value={doc.title} placeholder="Your job title" style={style} readOnly={readOnly} onDark={onDark} onChange={(v) => setDoc({ ...doc, title: v }, 't:title')} onFocus={() => setActive({ sec: 'head' })} />;
  const contact = (kind: Kind, style: TextStyle, onDark?: boolean) => renderLines({ sec: 'head', lines: doc.contact, set: (lines, key) => setDoc({ ...doc, contact: lines }, key), kind, style, placeholder: 'City, link or email', word: 'Contact line', onDark });
  const headBar = headOn && <Bar zoom={zoom}><Tool onPress={() => { const id = uid('l'); setDoc({ ...doc, contact: [...doc.contact, { id, text: '' }] }); edit?.setFresh(id); setActive({ sec: 'head', line: id }); }}>+ Contact line</Tool></Bar>;
  const header = () => {
    if (tpl === 'Modern') return (
      <View style={{ backgroundColor: accent, marginTop: -pad, marginHorizontal: -pad, paddingHorizontal: pad, paddingVertical: pad * 0.62, gap: 3 }}>
        {name(text(2.5, { color: '#fff', fontWeight: '700', letterSpacing: -0.6 }), true)}
        {role(text(1.2, { color: 'rgba(255,255,255,0.92)' }), true)}
        <View style={[styles.wrapRow, { marginTop: 4 }]}>{contact('inline', text(0.92, { color: 'rgba(255,255,255,0.85)' }), true)}</View>
        {headBar}
      </View>
    );
    if (tpl === 'Compact') return (
      <View style={[styles.split, { borderBottomWidth: 1.5, borderBottomColor: INK, paddingBottom: 8 }]}>
        <View style={styles.flex}>{name(text(2, { fontWeight: '700', letterSpacing: -0.4 }))}{role(text(1.1, { color: accent, fontWeight: '700' }))}</View>
        <View style={styles.sideRight}>{contact('stack', text(0.9, { color: SOFT, textAlign: 'right' }))}</View>
        {headBar}
      </View>
    );
    if (tpl === 'Classic') return (
      <View style={{ gap: 3, alignItems: 'stretch', borderBottomWidth: 1.5, borderBottomColor: INK, paddingBottom: 10 }}>
        {name(text(2.5, { fontWeight: '700', textAlign: 'center', letterSpacing: 0.5 }))}
        {role(text(1.15, { color: SOFT, textAlign: 'center', fontStyle: 'italic' }))}
        <View style={[styles.wrapRow, styles.centerRow]}>{contact('inline', small)}</View>
        {headBar}
      </View>
    );
    return (
      <View style={{ gap: 2 }}>
        {name(text(2.5, { fontWeight: '700', letterSpacing: -0.6 }))}
        {role(text(1.2, { color: accent, fontWeight: '700' }))}
        <View style={[styles.wrapRow, { marginTop: 4 }]}>{contact('inline', small)}</View>
        {headBar}
      </View>
    );
  };

  // ---- A job, a project or a degree ----
  const renderItem = (sec: RSection, item: RItem, i: number, narrow: boolean) => {
    const w = WORDS[sec.type];
    const on = !readOnly && active?.sec === sec.id && active.item === item.id && !active.line;
    const focus = () => setActive({ sec: sec.id, item: item.id });
    const set = (patch: Partial<RItem>, key?: string) => upItem(sec.id, item.id, (x) => ({ ...x, ...patch }), key);
    const fits = (e: Entry) => (sec.type === 'Projects' ? e.project === item.title : companyOf(e.project) === item.org);
    const addLine = (line: Partial<RLine> = {}) => { const id = uid('l'); set({ lines: [...item.lines, { id, text: '', ...line }] }); edit?.setFresh(id); setActive({ sec: sec.id, item: item.id, line: id }); };
    const when = readOnly ? (dates(item) ? <Text style={small}>{dates(item)}</Text> : null) : (
      <View style={styles.when}>
        <Drop bare width={264} hint="Start date" attrs={data({ edit: 'light' })} label={<Text style={[small, !item.start && styles.empty]}>{item.start || 'Start'}</Text>} menu={() => <DatePick value={item.start} onChange={(start) => set({ start })} />} />
        <Text style={small}> to </Text>
        <Drop bare width={264} hint="End date" attrs={data({ edit: 'light' })} label={<Text style={[small, !item.end && styles.empty]}>{item.end || 'End'}</Text>} menu={() => <DatePick end value={item.end} onChange={(end) => set({ end })} />} />
      </View>
    );
    const place = sec.type !== 'Projects';
    return (
      <View key={item.id} style={{ gap: 2 * sp }}>
        <View style={narrow ? undefined : styles.split}>
          <Editable value={item.title} placeholder={w.title} style={strong} box={narrow ? undefined : styles.flex} readOnly={readOnly} onChange={(title) => set({ title }, `t:${item.id}:title`)} onFocus={focus} />
          {when}
        </View>
        {readOnly ? ([item.org, place ? item.place : ''].filter(Boolean).length ? <Text style={text(1, { color: accent })}>{item.org}{item.org && place && item.place ? <Text style={soft}>, {item.place}</Text> : place ? <Text style={soft}>{item.place}</Text> : null}</Text> : null) : (
          <View style={styles.wrapRow}>
            <Editable value={item.org} placeholder={w.org} style={text(1, { color: accent })} multiline={false} onChange={(org) => set({ org }, `t:${item.id}:org`)} onFocus={focus} />
            {place && <><Text style={soft}>, </Text><Editable value={item.place} placeholder="City" style={soft} multiline={false} onChange={(v) => set({ place: v }, `t:${item.id}:place`)} onFocus={focus} /></>}
          </View>
        )}
        {item.lines.length > 0 && <View style={{ gap: 2 * sp, marginTop: 2 * sp }}>{renderLines({ sec: sec.id, item: item.id, lines: item.lines, set: (lines, key) => set({ lines }, key), kind: 'bullet', style: base, placeholder: w.line, word: 'Bullet', pick: fits })}</View>}
        {!readOnly && item.lines.length === 0 && <Pressable onPress={() => addLine()} style={styles.ghost} accessibilityRole="button" {...data({ noprint: '1' })}><Text style={styles.ghostText}>+ Add a bullet</Text></Pressable>}
        {on && (
          <Bar zoom={zoom}>
            <Tool hint="Move up" onPress={() => upSec(sec.id, (s) => ({ ...s, items: move(s.items, i, -1) }))}>↑</Tool>
            <Tool hint="Move down" onPress={() => upSec(sec.id, (s) => ({ ...s, items: move(s.items, i, 1) }))}>↓</Tool>
            <Tool onPress={() => addLine()}>+ Bullet</Tool>
            <Drop bare width={380} style={styles.tool} label={toolLabel('Bullet from log')} menu={(close) => logMenu(close, (e) => addLine({ text: e.text, from: e.id }), fits)} />
            <Tool onPress={() => { const fresh = newItem(); upSec(sec.id, (s) => { const items = [...s.items]; items.splice(i + 1, 0, fresh); return { ...s, items }; }); setActive({ sec: sec.id, item: fresh.id }); }}>+ {w.item} below</Tool>
            <Tool danger onPress={() => { upSec(sec.id, (s) => ({ ...s, items: s.items.filter((x) => x.id !== item.id) })); setActive({ sec: sec.id }); }}>Remove {w.item}</Tool>
          </Bar>
        )}
      </View>
    );
  };

  // ---- One section ----
  const renderSection = (sec: RSection, side: boolean) => {
    const shape = shapeOf(sec.type);
    const w = WORDS[sec.type];
    if (readOnly && (shape === 'text' ? !sec.text.trim() : shape === 'items' ? sec.items.length === 0 : !sec.lines.some((l) => l.text.trim()))) return null;
    const at = doc.sections.indexOf(sec);
    const on = !readOnly && active?.sec === sec.id && !active.item && !active.line;
    const focus = () => setActive({ sec: sec.id });
    const setLines = (lines: RLine[], key?: string) => upSec(sec.id, (s) => ({ ...s, lines }), key);
    const addItem = (item: RItem = newItem()) => { upSec(sec.id, (s) => ({ ...s, items: [...s.items, item] })); setActive({ sec: sec.id, item: item.id }); };
    const addLine = (line: Partial<RLine> = {}) => { const id = uid('l'); setLines([...sec.lines, { id, text: '', ...line }]); edit?.setFresh(id); setActive({ sec: sec.id, line: id }); };
    const headStyle = text(tpl === 'Classic' ? 0.92 : 0.86, { fontWeight: '700', letterSpacing: tpl === 'Classic' ? 2.2 : 1.3, textTransform: 'uppercase', color: tpl === 'Modern' || tpl === 'Classic' ? INK : accent, ...center });
    const title = <Editable value={sec.title} placeholder="Section title" style={headStyle} multiline={tpl === 'Compact'} box={tpl === 'Compact' || tpl === 'Classic' ? undefined : styles.flex} readOnly={readOnly} onChange={(v) => upSec(sec.id, (s) => ({ ...s, title: v }), `t:${sec.id}`)} onFocus={focus} />;
    const heading = tpl === 'Modern' ? <View style={styles.headRow}><View style={[styles.tick, { backgroundColor: accent }]} />{title}</View>
      : tpl === 'Classic' ? <View style={styles.headRow}><View style={styles.rule} />{title}<View style={styles.rule} /></View>
      : tpl === 'Compact' ? title
      : <View style={[styles.headRow, { borderBottomWidth: 1, borderBottomColor: side ? `${accent}55` : RULE, paddingBottom: 3 }]}>{title}</View>;

    const tagKind: Kind = tpl === 'Modern' || tpl === 'Sidebar' ? 'chip' : 'inline';
    const body = shape === 'text' ? <Editable value={sec.text} placeholder={w.line} style={{ ...base, ...center }} readOnly={readOnly} onChange={(v) => upSec(sec.id, (s) => ({ ...s, text: v }), `t:${sec.id}:text`)} onFocus={focus} />
      : shape === 'items' ? <View style={{ gap: 9 * sp }}>{sec.items.map((item, i) => renderItem(sec, item, i, side))}</View>
      : shape === 'tags' ? <View style={[styles.wrapRow, tagKind === 'chip' && styles.chips, tpl === 'Classic' && styles.centerRow]}>{renderLines({ sec: sec.id, lines: sec.lines, set: setLines, kind: tagKind, style: tagKind === 'chip' ? text(0.9) : base, placeholder: w.line, word: 'Skill' })}</View>
      : <View style={{ gap: 2 * sp }}>{renderLines({ sec: sec.id, lines: sec.lines, set: setLines, kind: 'bullet', style: base, placeholder: w.line, word: 'Line' })}</View>;
    const none = !readOnly && (shape === 'items' ? sec.items.length === 0 : shape !== 'text' && sec.lines.length === 0);
    const have = sec.lines.map((l) => l.text.trim().toLowerCase());
    const shownInLog = Object.keys(LOG_SKILLS).filter((s) => !have.includes(s.toLowerCase()) && entries.some((e) => !e.sensitive && e.tags.some((t) => LOG_SKILLS[s].includes(t))));
    const fromProjects = PROJECT_INFO.filter((p) => !sec.items.some((i) => i.title === p.name));
    const bar = on && (
      <Bar zoom={zoom}>
        <Tool hint="Move section up" onPress={() => setDoc({ ...doc, sections: move(doc.sections, at, -1) })}>↑</Tool>
        <Tool hint="Move section down" onPress={() => setDoc({ ...doc, sections: move(doc.sections, at, 1) })}>↓</Tool>
        {shape === 'items' && <Tool onPress={() => addItem()}>+ Add a {w.item}</Tool>}
        {shape === 'items' && sec.type === 'Projects' && <Drop bare width={340} style={styles.tool} label={toolLabel('From your projects')} menu={(close) => <>
          <MenuLabel>Projects in your log</MenuLabel>
          {fromProjects.map((p) => <MenuItem key={p.name} note={`${p.company} · ${p.tech.slice(0, 3).join(', ')}`} onPress={() => { addItem({ ...newItem(), title: p.name, org: p.links.find((l) => l.includes('.')) ?? p.company, lines: [{ id: uid('l'), text: p.what }] }); close(); }}>{p.name}</MenuItem>)}
        </>} />}
        {shape === 'tags' && <Tool onPress={() => addLine()}>+ Add a skill</Tool>}
        {shape === 'tags' && <Drop bare width={300} style={styles.tool} label={toolLabel('Shown in your log')} menu={(close) => <>
          <MenuLabel>Skills your log shows, not listed yet</MenuLabel>
          {shownInLog.map((s) => <MenuItem key={s} onPress={() => { setLines([...sec.lines.filter((l) => l.text.trim()), { id: uid('l'), text: s }]); close(); }}>{s}</MenuItem>)}
          {shownInLog.length === 0 && <T size="sm" tone="soft" style={styles.none}>Every skill your log shows is already listed.</T>}
        </>} />}
        {shape === 'lines' && <Tool onPress={() => addLine()}>+ Add a line</Tool>}
        {shape === 'lines' && <Drop bare width={380} style={styles.tool} label={toolLabel('From log')} menu={(close) => logMenu(close, (e) => addLine({ text: e.text, from: e.id }))} />}
        <Tool onPress={() => { upSec(sec.id, (s) => ({ ...s, hidden: true })); setActive(null); }}>Hide</Tool>
        <Tool danger onPress={() => { setDoc({ ...doc, sections: doc.sections.filter((s) => s.id !== sec.id) }); setActive(null); }}>Remove section</Tool>
      </Bar>
    );
    const empty = none && (
      <Pressable onPress={() => (shape === 'items' ? addItem() : addLine())} style={styles.ghost} accessibilityRole="button" {...data({ noprint: '1' })}>
        <Text style={styles.ghostText}>+ Add a {w.item}</Text>
      </Pressable>
    );
    if (tpl === 'Compact' && !side) return (
      <View key={sec.id} style={[styles.gutterRow, { marginTop: 11 * sp, paddingTop: 9 * sp }]}>
        <View style={styles.gutter}>{heading}</View>
        <View style={[styles.flex, { gap: 4 * sp }]}>{body}{empty}</View>
        {bar}
      </View>
    );
    return <View key={sec.id} style={{ marginTop: 16 * sp, gap: 6 * sp }}>{heading}{body}{empty}{bar}</View>;
  };

  const shown = doc.sections.filter((s) => !s.hidden);
  const addSection = !readOnly && (
    <View style={styles.addRow} {...data({ noprint: '1' })}>
      <Drop bare width={250} style={styles.ghost} label={<Text style={styles.ghostText}>+ Add a section ▾</Text>} menu={(close) => <>
        <MenuLabel>What kind of section?</MenuLabel>
        {SECTION_TYPES.map((type) => <MenuItem key={type} note={WORDS[type].line} onPress={() => { const fresh = newSection(type); setDoc({ ...doc, sections: [...doc.sections, fresh] }); setActive({ sec: fresh.id }); close(); }}>{type}</MenuItem>)}
      </>} />
      {shown.length === 0 && <Text style={styles.ghostText}>The page is empty. Start with a summary or your experience.</Text>}
    </View>
  );
  const pages = Math.max(1, Math.ceil((ratio * A4.w - 4) / A4.h));
  const breaks = !readOnly && Array.from({ length: pages - 1 }, (_, i) => (
    <View key={i} style={[styles.break, { top: (i + 1) * A4.h }]} {...data({ noprint: '1' })}><Text style={styles.breakText}>page {i + 2} starts here</Text></View>
  ));
  const paper: ViewStyle = { width: A4.w, minHeight: A4.h, backgroundColor: '#fff' };
  const measure = { onLayout: (e: { nativeEvent: { layout: { width: number; height: number } } }) => { const { width, height } = e.nativeEvent.layout; if (width > 0) setRatio(height / width); } };

  if (tpl === 'Sidebar') {
    const isSide = (s: RSection) => s.type === 'Skills' || s.type === 'Education' || s.type === 'Certifications';
    return (
      <View style={[paper, styles.cols, !readOnly && styles.shadow]} {...measure} {...data({ sheet: '1' })}>
        <View style={{ width: '33%', backgroundColor: `${accent}18`, paddingHorizontal: pad * 0.5, paddingVertical: pad }}>
          <View style={{ gap: 3 }}>
            {name(text(1.9, { fontWeight: '700', letterSpacing: -0.4 }))}
            {role(text(1.05, { color: accent, fontWeight: '700' }))}
            <View style={{ marginTop: 6, gap: 1 }}>{contact('stack', small)}</View>
            {headBar}
          </View>
          {shown.filter(isSide).map((s) => renderSection(s, true))}
        </View>
        <View style={{ flex: 1, paddingHorizontal: pad * 0.62, paddingVertical: pad - 16 * sp }}>
          {shown.filter((s) => !isSide(s)).map((s) => renderSection(s, false))}
          {addSection}
        </View>
        {breaks}
      </View>
    );
  }
  return (
    <View style={[paper, { padding: pad }, !readOnly && styles.shadow]} {...measure} {...data({ sheet: '1' })}>
      {header()}
      {shown.map((s) => renderSection(s, false))}
      {addSection}
      {breaks}
    </View>
  );
}

/** A tiny drawing of a template, for the picker. */
export function Thumb({ id, accent }: { id: TemplateId; accent: string }) {
  const bar = (w: number | `${number}%`, color = '#d9d5ca', h = 3) => <View style={{ width: w, height: h, borderRadius: 2, backgroundColor: color }} />;
  const lines = (n: number) => Array.from({ length: n }, (_, i) => <View key={i}>{bar(`${[92, 78, 86, 64, 90, 72][i % 6]}%`)}</View>);
  const block = <View style={styles.thumbBlock}>{bar(22, accent)}{lines(3)}</View>;
  return (
    <View style={styles.thumb}>
      {id === 'Sidebar' ? (
        <View style={styles.thumbCols}>
          <View style={[styles.thumbSide, { backgroundColor: `${accent}22` }]}>{bar(20, INK, 4)}{lines(5)}</View>
          <View style={[styles.thumbMain, styles.thumbRight]}>{block}{block}</View>
        </View>
      ) : (
        <View style={styles.thumbPad}>
          {id === 'Modern' ? <View style={[styles.thumbBand, { backgroundColor: accent }]}>{bar(26, '#fff', 4)}</View>
            : id === 'Classic' ? <View style={styles.thumbCenter}>{bar(30, INK, 4)}{bar(42)}</View>
            : id === 'Compact' ? <View style={styles.thumbSplit}>{bar(26, INK, 4)}{bar(14)}</View>
            : <View style={styles.thumbBlock}>{bar(30, INK, 4)}{bar(18, accent)}</View>}
          {id === 'Compact' ? [0, 1, 2].map((i) => <View key={i} style={styles.thumbGutter}>{bar(10, accent)}<View style={styles.thumbMain}>{lines(2)}</View></View>)
            : id === 'Classic' ? [0, 1].map((i) => <View key={i} style={styles.thumbBlock}><View style={styles.thumbCenter}>{bar(18, INK)}</View>{lines(3)}</View>)
            : <>{block}{block}</>}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  shadow: { shadowColor: '#000', shadowOpacity: 0.16, shadowRadius: 22, shadowOffset: { width: 0, height: 8 } },
  cols: { flexDirection: 'row' },
  split: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  sideRight: { alignItems: 'flex-end', maxWidth: '45%' },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  centerRow: { justifyContent: 'center' },
  chips: { gap: 5 },
  when: { flexDirection: 'row', alignItems: 'center', flexShrink: 0 },
  empty: { color: '#a9a69c' },
  bullet: { flexDirection: 'row', gap: 7, alignItems: 'flex-start' },
  inline: { flexDirection: 'row', alignItems: 'center' },
  sep: { marginHorizontal: 6, color: '#a9a69c' },
  chip: { borderWidth: 1, paddingHorizontal: 7, paddingVertical: 1 },
  mark: { position: 'absolute', left: -13, top: 2, fontSize: 9, lineHeight: 12, color: Brand.orange },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  tick: { width: 18, height: 4, borderRadius: 2 },
  rule: { flex: 1, height: 1, backgroundColor: RULE },
  gutterRow: { flexDirection: 'row', gap: 16, borderTopWidth: 1, borderTopColor: RULE },
  gutter: { width: 108 },
  bar: { position: 'absolute', bottom: '100%', marginBottom: 5, flexDirection: 'row', alignItems: 'center', gap: 1, padding: 3, borderRadius: 10, backgroundColor: '#14161a', shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  barRight: { right: 0 },
  barLeft: { left: 0 },
  tool: { paddingVertical: 4, paddingHorizontal: 8, borderRadius: 7 },
  toolOn: { backgroundColor: 'rgba(255,255,255,0.16)' },
  toolText: { color: '#f6f4ee', fontSize: 12, lineHeight: 16, fontWeight: '600', ...({ whiteSpace: 'nowrap' } as object) },
  danger: { color: '#ff9d7a' },
  source: { color: '#f2b705', fontSize: 11.5, lineHeight: 16, paddingHorizontal: 8, ...({ whiteSpace: 'nowrap' } as object) },
  ghost: { alignSelf: 'flex-start', borderWidth: 1, borderStyle: 'dashed', borderColor: '#c9c5ba', borderRadius: 8, paddingVertical: 4, paddingHorizontal: 10 },
  ghostText: { color: '#8a8679', fontSize: 12.5, lineHeight: 17 },
  addRow: { marginTop: 18, flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  break: { pointerEvents: 'none', position: 'absolute', left: 0, right: 0, borderTopWidth: 1, borderStyle: 'dashed', borderTopColor: '#ff5a1f', alignItems: 'flex-end' },
  breakText: { fontSize: 10, lineHeight: 13, color: '#ff5a1f', backgroundColor: '#fff', paddingHorizontal: 6, marginTop: -7, marginRight: 8 },
  none: { padding: 10 },
  pick: { padding: 6, gap: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, paddingHorizontal: 4 },
  between: { justifyContent: 'space-between' },
  thumb: { width: 84, height: 112, backgroundColor: '#fff', borderRadius: 5, borderWidth: 1, borderColor: '#dedad0', overflow: 'hidden' },
  thumbPad: { flex: 1, padding: 8, gap: 7 },
  thumbBand: { margin: -8, marginBottom: 0, padding: 8, paddingVertical: 9 },
  thumbCenter: { alignItems: 'center', gap: 3 },
  thumbSplit: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  thumbBlock: { gap: 3 },
  thumbGutter: { flexDirection: 'row', gap: 5 },
  thumbCols: { flex: 1, flexDirection: 'row' },
  thumbSide: { width: 28, padding: 5, gap: 4 },
  thumbMain: { flex: 1, gap: 3 },
  thumbRight: { padding: 7, gap: 7 },
});
