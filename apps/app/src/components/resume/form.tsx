// The resume on a phone: a form, one section open at a time, with the page itself always a press away.
// The same resume, the same store and the same looks as on a wide window. Works in the iOS and Android
// apps too, without the page picture.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { Chevron, Drop, IconButton, MenuItem, Sheet as Slide } from '@/components/popover';
import { Button, Card, Field, Meta, Row, Screen, Segmented, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { adviseLine } from '@/data/resume-advice';
import { KINDS, LEVELS, bullet, fromEntry, hasLabel, isBlock, isProject, item as newItem, linesAt, moveSection, plain, shapeOf, showDate, stepEl, toYm, traceDay, type Bullet, type Doc, type Item, type Sec, type Sel } from '@/data/resume-doc';
import { layoutOf } from '@/data/resume-layout';
import { WIDGETS, WIDGET_GROUPS, addAfter, addAt, makeWidget, type Widget } from '@/data/resume-widgets';
import { linesToImprove } from '@/data/resume-fit';
import { useWriter } from '@/data/writer';
import { useTheme } from '@/hooks/use-theme';

import { HAS_PAGE, PhoneAdd, PhoneLook, PhonePanel, PhonePrint, WholePage, printNow, saveText, saveWord } from './index';
import { JobLines } from './job-lines';
import { freshFor } from './related';
import { savedLine } from './saved';
import type { Resumes } from './use-resumes';

const TABS = ['Write', 'Arrange', 'Look', 'Check'] as const;
type Change = (fn: (d: Doc) => void, key?: string) => void;

export function FormEditor({ r, home, open }: { r: Resumes; home: () => void; open: (id: string) => void }) {
  const doc = r.doc as Doc, { store, state, live, source } = r, change = store.change, saved = savedLine(live, state), theme = useTheme(), { on: writing } = useWriter();
  const [tab, setTab] = useState<(typeof TABS)[number]>('Write'), [shown, setShown] = useState<string | null>('header'), [page, setPage] = useState(false), [adding, setAdding] = useState(false), [long, setLong] = useState({ pages: 1, over: 0 }), pages = long.pages, [better, setBetter] = useState<{ sec: string; item: string } | null>(null), [log, setLog] = useState<{ sec: string; item: string } | null>(null);
  const add = (w: Widget, at?: { list: string; beforeId: string | null }, after?: string | null) => { const s = makeWidget(w, doc, source); change((d) => { if (at) addAt(d, s, at.list, at.beforeId); else addAfter(d, s, after !== undefined ? after : shown && shown !== 'header' ? shown : null); }); setShown(s.id); setAdding(false); setTab('Write'); setTimeout(() => globalThis.document?.getElementById(`section-${s.id}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 350); };
  const goTo = (sel: Sel) => { setTab('Write'); setShown(sel.sec); };
  const panel = { r, long, open, goTo, toAdd: () => setAdding(true), toDetails: () => goTo({ sec: 'header' }) };
  const target = log && doc.sections.find((s) => s.id === log.sec)?.items.find((i) => i.id === log.item);
  return (
    <Screen title={doc.name} lede={`${saved.text}. ${pages} ${pages === 1 ? 'page' : 'pages'}.`} action={(
      <Row>
        <Button quiet icon="arrow-left" onPress={home}>All</Button>
        <Drop label="Download" icon="download" width={230} menu={(close) => <><MenuItem icon="file-text" onPress={() => { close(); printNow(doc); }}>PDF</MenuItem><MenuItem icon="file" onPress={() => { close(); void saveWord(doc); }}>Word</MenuItem><MenuItem icon="align-left" onPress={() => { close(); saveText(doc); }}>Plain text</MenuItem></>} />
        <Drop bare hint="More" width={230} label={<View style={styles.dots}><Icon name="more-horizontal" size={18} /></View>} menu={(close) => <><MenuItem icon="rotate-ccw" onPress={() => { close(); store.undo(); }}>Undo</MenuItem><MenuItem icon="copy" onPress={() => { close(); store.duplicate(doc.id); const id = store.get().openId; if (id) open(id); }}>Duplicate</MenuItem></>} />
      </Row>
    )}>
      {HAS_PAGE && <Segmented options={TABS} value={tab} onChange={setTab} />}
      {tab !== 'Write' && PhonePanel ? <PhonePanel {...panel} which={tab.toLowerCase() as 'look'} /> : (
        <>
          <Fold title="You" icon="user" note={`${plain(doc.header.name)}${HAS_PAGE ? ', details and photo' : ''}`} on={shown === 'header'} toggle={() => setShown(shown === 'header' ? null : 'header')}>
            <Field label="Name of this resume" value={doc.name} onChangeText={(t) => store.rename(doc.id, t.slice(0, 80))} />
            {PhonePanel ? <PhonePanel {...panel} which="details" /> : <>
              <Field label="Your name" value={plain(doc.header.name)} onChangeText={(t) => change((d) => { d.header.name = t; }, 'f:n')} />
              <Field label="What you do" value={plain(doc.header.title)} onChangeText={(t) => change((d) => { d.header.title = t; }, 'f:t')} />
              {doc.header.contact.map((c, n) => <Row key={c.id} style={styles.line}><Field box={styles.flex} label={n ? undefined : 'City, email, phone, links'} accessibilityLabel="Contact" value={plain(c.text)} onChangeText={(t) => change((d) => { const x = d.header.contact.find((y) => y.id === c.id); if (x) x.text = t; }, `f:${c.id}`)} /><IconButton icon="x" size={32} tone="soft" label="Remove" onPress={() => change((d) => { d.header.contact = d.header.contact.filter((y) => y.id !== c.id); })} /></Row>)}
              <Row><Button quiet icon="plus" onPress={() => change((d) => { d.header.contact.push(bullet()); })}>Add a contact line</Button></Row>
            </>}
          </Fold>
          {doc.sections.map((s) => <View key={s.id} nativeID={`section-${s.id}`}><Section s={s} doc={doc} change={change} on={shown === s.id} toggle={() => setShown(shown === s.id ? null : s.id)} fresh={(it) => freshFor(doc, it, source).length} openLog={(item) => setLog({ sec: s.id, item })} improve={writing ? (item) => setBetter({ sec: s.id, item }) : undefined} /></View>)}
          <Row><Button quiet icon="plus" onPress={() => setAdding(true)}>Add a section</Button></Row>
        </>
      )}
      <Slide open={page} onClose={() => setPage(false)} title={doc.name} icon="file-text"><View style={styles.scroll}>{WholePage && <WholePage doc={doc} />}</View></Slide>
      <Slide open={adding} onClose={() => setAdding(false)} title="Add a section" icon="plus-square">
        {PhoneAdd ? <View style={styles.list}><PhoneAdd r={r} add={add} /></View> : (
          <View style={styles.list}>
            <T size="sm" tone="soft">Press one to put it after the section that is open. Prompts never print.</T>
            {WIDGET_GROUPS.map((g) => (
              <View key={g} style={styles.group}>
                <T bold size="sm">{g}</T>
                <View style={styles.tiles}>
                  {WIDGETS.filter((w) => w.group === g).map((w) => <Pressable key={w.id} onPress={() => add(w)} accessibilityRole="button" accessibilityLabel={`Add ${w.name}. ${w.says}`} style={({ pressed }) => [styles.tile, { borderColor: theme.line, backgroundColor: pressed ? theme.backgroundSelected : theme.backgroundElement }]}><Icon name={w.icon as IconName} size={16} tone="soft" /><T size="sm" style={styles.flex}>{w.name}</T></Pressable>)}
                </View>
              </View>
            ))}
          </View>
        )}
      </Slide>
      <Slide open={!!target} onClose={() => setLog(null)} title="From your log" icon="book-open">
        <View style={styles.list}>
          {target && freshFor(doc, target, source).map((e) => <Card key={e.id}><T size="sm">{e.text}</T><Row style={styles.between}><T size="xs" tone="soft">{traceDay(e.date) || 'From your resume'}</T><Button quiet icon="plus" onPress={() => change((d) => { const x = d.sections.find((s) => s.id === log!.sec)?.items.find((i) => i.id === log!.item); if (x) { x.bullets = x.bullets.filter((b) => plain(b.text).trim()); x.bullets.push(fromEntry(e)); } })}>Add</Button></Row></Card>)}
          {target && !freshFor(doc, target, source).length && <T size="sm" tone="soft">Everything in your log for this one is on the page.</T>}
        </View>
      </Slide>
      {better && <JobLines doc={doc} at={better} change={change} close={() => setBetter(null)} />}
      {PhoneLook && !page && !adding && <PhoneLook onPress={() => setPage(true)} pages={pages} />}
      {PhonePrint && <PhonePrint doc={doc} onPages={setLong} />}
    </Screen>
  );
}

function Fold({ title, note, icon, on, toggle, children, off, tools }: { title: string; note?: string; icon: IconName; on: boolean; toggle: () => void; children: React.ReactNode; off?: boolean; tools?: React.ReactNode }) {
  return (
    <Card style={off && styles.off}>
      <Row style={styles.fold}>
        <Pressable onPress={toggle} accessibilityRole="button" accessibilityState={{ expanded: on }} style={styles.foldName}><Icon name={icon} size={16} tone="soft" /><View style={styles.flex}><T bold>{title}</T>{!on && !!note && <T size="xs" tone="soft" numberOfLines={1}>{note}</T>}</View><Chevron open={on} /></Pressable>
        {tools}
      </Row>
      {on && <View style={styles.body}>{children}</View>}
    </Card>
  );
}

function Section({ s, doc, change, on, toggle, fresh, openLog, improve }: { improve?: (item: string) => void; s: Sec; doc: Doc; change: Change; on: boolean; toggle: () => void; fresh: (it: Item) => number; openLog: (item: string) => void }) {
  const info = KINDS[s.kind], shape = shapeOf(s), mine = (d: Doc) => d.sections.find((x) => x.id === s.id);
  const [item, setItem] = useState<string | null>(null);
  const note = s.items.length ? s.items.map((i) => plain(i.org) || plain(i.title)).filter(Boolean).join(', ') : plain(s.text) || s.bullets.map((b) => plain(b.text)).filter(Boolean).join(', ');
  const layout = layoutOf(doc.design), other = s.column === 'side' ? 'main' : 'side', block = isBlock(s.kind);
  return (
    <Fold title={plain(s.title) || info.title} note={s.hidden ? 'Hidden' : block ? info.says : note} icon={info.icon as IconName} on={on} toggle={toggle} off={s.hidden}
      tools={<Drop bare hint={`More for ${plain(s.title) || info.title}`} width={210} label={<View style={styles.dots}><Icon name="more-vertical" size={16} tone="soft" /></View>} menu={(close) => <>
        <MenuItem icon="arrow-up" onPress={() => { change((d) => stepEl(d, { sec: s.id }, -1, layout.two)); close(); }}>Move up</MenuItem>
        <MenuItem icon="arrow-down" onPress={() => { change((d) => stepEl(d, { sec: s.id }, 1, layout.two)); close(); }}>Move down</MenuItem>
        {layout.two && <MenuItem icon="columns" onPress={() => { change((d) => moveSection(d, s.id, other, null)); close(); }}>{`Move to the ${layout.names[other].toLowerCase()}`}</MenuItem>}
        <MenuItem icon={s.hidden ? 'eye' : 'eye-off'} onPress={() => { change((d) => { const x = mine(d); if (x) x.hidden = !x.hidden; }); close(); }}>{s.hidden ? 'Show' : 'Hide'}</MenuItem>
        <MenuItem icon="trash-2" danger onPress={() => { change((d) => { d.sections = d.sections.filter((x) => x.id !== s.id); }); close(); }}>Remove</MenuItem>
      </>} />}>
      {s.kind === 'custom' && <Field label="Heading" value={s.title} onChangeText={(t) => change((d) => { const x = mine(d); if (x) x.title = t; }, `f:${s.id}:t`)} />}
      {s.kind === 'spacer' && <Row><Button quiet icon="minimize-2" onPress={() => change((d) => { const x = mine(d); if (x) x.size = Math.max(6, (x.size ?? 18) - 6); })}>Shorter</Button><Button quiet icon="maximize-2" onPress={() => change((d) => { const x = mine(d); if (x) x.size = Math.min(120, (x.size ?? 18) + 6); })}>Taller</Button></Row>}
      {s.kind === 'divider' && <T size="sm" tone="soft">A fine line. Nothing to fill in.</T>}
      {info.text && <Field tall accessibilityLabel={info.title} placeholder={info.ph.text} value={s.text} onChangeText={(t) => change((d) => { const x = mine(d); if (x) x.text = t; }, `f:${s.id}:x`)} />}
      {info.items && s.items.map((it) => {
        const open = item === it.id || s.items.length === 1, set = (key: 'title' | 'org' | 'place' | 'start' | 'end' | 'tech' | 'link') => (t: string) => change((d) => { const x = mine(d)?.items.find((i) => i.id === it.id); if (x) { x[key] = t; if (key === 'org') delete x.mark; } }, `f:${it.id}:${key}`), done = (key: 'start' | 'end') => () => change((d) => { const x = mine(d)?.items.find((i) => i.id === it.id); if (x) x[key] = toYm(x[key]); }, `f:${it.id}:${key}`);
        const n = fresh(it);
        return (
          <View key={it.id} style={styles.item}>
            <Pressable onPress={() => setItem(open ? null : it.id)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.foldName}><View style={styles.flex}><T bold size="sm">{plain(it.title) || info.ph.title}</T><T size="xs" tone="soft">{plain(it.org) || info.ph.org}</T></View><Chevron open={open} /></Pressable>
            {open && <>
              <Field label={info.ph.title} value={it.title} onChangeText={set('title')} /><Field label={info.ph.org} value={it.org} onChangeText={set('org')} /><Field label="Place" value={it.place} onChangeText={set('place')} />
              <Row style={styles.line}><Field box={styles.flex} label="Start" value={showDate(it.start, 'short')} onChangeText={set('start')} onBlur={done('start')} placeholder="May 2023" /><Field box={styles.flex} label="End" value={it.end ? showDate(it.end, 'short') : ''} onChangeText={set('end')} onBlur={done('end')} placeholder="Present" /></Row>
              <Lines all={it.bullets} at={{ sec: s.id, item: it.id }} change={change} ended={!!it.end} advise={s.kind === 'experience' || isProject(s.kind)} />
              <Row><Button quiet icon="plus" onPress={() => change((d) => { linesAt(d, s.id, it.id)?.push(bullet()); })}>Add a line</Button>{n > 0 && <Button quiet icon="book-open" onPress={() => openLog(it.id)}>{`From your log (${n})`}</Button>}{improve && linesToImprove(it).length > 0 && <Button quiet icon="feather" onPress={() => improve(it.id)}>Improve these lines</Button>}</Row>
              {isProject(s.kind) && <><Field label="Tools used" value={it.tech ?? ''} onChangeText={set('tech')} /><Field label="Link" value={it.link ?? ''} onChangeText={set('link')} /></>}
              {s.items.length > 1 && <Row><Button quiet danger icon="trash-2" onPress={() => change((d) => { const x = mine(d); if (x) x.items = x.items.filter((i) => i.id !== it.id); })}>Remove this one</Button></Row>}
            </>}
          </View>
        );
      })}
      {info.items && <Row><Button quiet icon="plus" onPress={() => { const one = newItem({ bullets: [bullet()] }); change((d) => { mine(d)?.items.push(one); }); setItem(one.id); }}>{`Add ${s.kind === 'experience' ? 'a job' : 'one'}`}</Button></Row>}
      {shape === 'tags' ? <Field tall label="Separate them with commas" value={s.bullets.map((b) => b.text).join(', ')} onChangeText={(t) => change((d) => { const x = mine(d); if (x) x.bullets = t.split(',').map((w, n) => ({ ...(x.bullets[n] ?? bullet()), text: n ? w.replace(/^ /, '') : w })); }, `f:${s.id}:tags`)} />
        : shape && <><Lines all={s.bullets} at={{ sec: s.id }} change={change} label={hasLabel(shape)} levels={shape === 'bars' || shape === 'words'} hint={shape === 'by' ? 'Who said it, and what they do' : undefined} /><Row><Button quiet icon="plus" onPress={() => change((d) => { mine(d)?.bullets.push(bullet()); })}>Add a line</Button></Row></>}
      {!doc.sections.includes(s) && <Meta>Gone</Meta>}
    </Fold>
  );
}

function Lines({ all, at, change, label, levels, hint, ended, advise }: { all: Bullet[]; at: { sec: string; item?: string }; change: Change; label?: boolean; levels?: boolean; hint?: string; ended?: boolean; advise?: boolean }) {
  const [on, setOn] = useState<string | null>(null);
  return <>{all.map((b, n) => {
    const edit = (key: 'text' | 'label') => (t: string) => change((d) => { const x = linesAt(d, at.sec, at.item)?.find((y) => y.id === b.id); if (x) x[key] = t; }, `f:${b.id}:${key}`), tips = advise && on === b.id ? adviseLine(b.text, { ended }) : [];
    return (
      <View key={b.id} style={styles.gap}>
        <Row style={styles.line}>
          {label && <Field box={styles.label} accessibilityLabel="Name" value={b.label ?? ''} onChangeText={edit('label')} placeholder="Name" />}
          <Field tall={!label && !levels} style={!label && !levels && styles.words} box={styles.flex} accessibilityLabel={`Line ${n + 1}`} value={b.text} onChangeText={edit('text')} onFocus={() => setOn(b.id)} placeholder={advise ? 'What did you do, and what came of it?' : levels ? 'A skill' : hint ?? ''} />
          {levels && <Drop label={b.level ? LEVELS[b.level - 1] : 'Level'} width={180} menu={(close) => LEVELS.map((l, i) => <MenuItem key={l} selected={b.level === i + 1} onPress={() => { change((d) => { const x = linesAt(d, at.sec, at.item)?.find((y) => y.id === b.id); if (x) x.level = b.level === i + 1 ? undefined : i + 1; }); close(); }}>{l}</MenuItem>)} />}
          <IconButton icon="x" size={32} tone="soft" label={`Remove line ${n + 1}`} onPress={() => change((d) => { const l = linesAt(d, at.sec, at.item), i = l?.findIndex((y) => y.id === b.id) ?? -1; if (l && i >= 0) l.splice(i, 1); })} />
        </Row>
        {tips.map((a) => <T key={a.id} size="xs" tone="soft"><T size="xs" bold>{a.say}. </T>{a.how}</T>)}
      </View>
    );
  })}</>;
}

const styles = StyleSheet.create({
  group: { gap: Spacing.two },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  tile: { flexDirection: 'row', alignItems: 'center', gap: 9, width: '48%', minHeight: 46, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderRadius: 9 },
  flex: { flex: 1, minWidth: 0 },
  dots: { padding: 8 },
  fold: { flexWrap: 'nowrap' },
  foldName: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 2, minHeight: 34 },
  body: { gap: Spacing.two + 4, paddingTop: Spacing.one },
  off: { opacity: 0.6 },
  item: { gap: Spacing.two + 2 },
  line: { flexWrap: 'nowrap', alignItems: 'flex-end' },
  label: { width: 110 },
  words: { minHeight: 64 },
  gap: { gap: 3 },
  list: { padding: Spacing.three, gap: Spacing.two + 2, ...({ overflowY: 'auto' } as object), flex: 1 },
  scroll: { flex: 1, padding: Spacing.two, ...({ overflowY: 'auto' } as object) },
  between: { justifyContent: 'space-between' },
});
