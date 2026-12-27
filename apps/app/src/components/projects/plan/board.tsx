// The plan of a project: a board from Idea to Done. A card is dragged with the mouse, or moved from its menu, which is also the
// way from the keyboard and on a phone, where one column shows at a time. It is private; only a card its person puts on the case
// study leaves it. Nothing is written in the log by itself: a finished card only offers it.
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { dateLabel } from '@/components/date-field';
import { Choice } from '@/components/forms';
import { Icon } from '@/components/icon';
import { Drop, MenuItem, MenuLabel } from '@/components/popover';
import { Button, Card, Done, Field, Notice, Pill, Progress, Row, T, Warn, useWide } from '@/components/ui';
import { Brand, Radius, Spacing } from '@/constants/theme';
import type { ProjectFull } from '@/data/next';
import { useWorkData } from '@/data/next';
import { COLUMNS, COLUMN_NAME, inColumn, orderFor, useProjectPlan, type Column, type Task, type TaskDraft } from '@/data/project-plan';
import { useStore } from '@/data/store';
import { lineOf, useLoad } from '@/data/use-load';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';

import { MAX_FEATURES } from '../features';
import { SuggestCards } from './suggest';
import { TaskSheet } from './task';

const TONE: Record<Column, string> = { idea: Brand.sun, planned: '#8b8f98', building: Brand.orange, done: Brand.teal };
const today = () => new Date().toISOString().slice(0, 10);

/** The browser's own drag and drop on a card or a column. */
type Drag = { start: (id: string) => void; end: () => void; over: (at: string) => void; drop: (column: Column, beforeId?: string) => void };
const cardGrip = (task: Task, drag: Drag) => (el: unknown) => {
  if (Platform.OS !== 'web' || !el) return;
  const node = el as HTMLElement;
  node.draggable = true;
  node.ondragstart = (e) => { e.dataTransfer?.setData('text/plain', task.title); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'; drag.start(task.id); };
  node.ondragend = drag.end;
  node.ondragover = (e) => { e.preventDefault(); e.stopPropagation(); drag.over(task.id); };
  node.ondrop = (e) => { e.preventDefault(); e.stopPropagation(); drag.drop(task.column, task.id); };
};
const laneGrip = (column: Column, drag: Drag) => (el: unknown) => {
  if (Platform.OS !== 'web' || !el) return;
  const node = el as HTMLElement;
  node.ondragover = (e) => { e.preventDefault(); drag.over(column); };
  node.ondrop = (e) => { e.preventDefault(); drag.drop(column); };
};

function TaskCard({ task: t, featured, lifted, over, drag, first, last, onOpen, onMove, onStep, onFeature }: {
  task: Task; featured: boolean; lifted: boolean; over: boolean; drag: Drag; first: boolean; last: boolean; onOpen: () => void; onMove: (c: Column) => void; onStep: (by: 1 | -1) => void; onFeature: () => void;
}) {
  const theme = useTheme(), late = t.due !== '' && t.column !== 'done' && t.due < today();
  return (
    <View ref={cardGrip(t, drag)} style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: over ? Brand.orange : theme.line }, lifted && styles.lifted]}>
      <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={`Open ${t.title}`}>
        {t.pictures[0] && <Image source={{ uri: t.pictures[0].url }} style={styles.shot} contentFit="cover" alt="" />}
        <View style={styles.words}><T size="sm" bold>{t.title}</T>{t.problem !== '' && <T size="sm" tone="soft" numberOfLines={2}>{t.problem}</T>}</View>
      </Pressable>
      <View style={styles.foot}>
        <Row gap={Spacing.two} style={styles.flex}>
          {t.size !== '' && <T size="xs" tone="soft">{t.size[0].toUpperCase() + t.size.slice(1)}</T>}
          {t.due !== '' && t.column !== 'done' && <Row gap={4}><Icon name="calendar" size={12} color={late ? theme.danger : theme.textSecondary} /><T size="xs" style={{ color: late ? theme.danger : theme.textSecondary }}>{late ? 'Was due ' : ''}{dateLabel(t.due).replace(/ \d{4}$/, '')}</T></Row>}
          {t.entryIds.length > 0 && <Row gap={4}><Icon name="file-text" size={12} tone="soft" /><T size="xs" tone="soft">{t.entryIds.length}</T></Row>}
          {featured && <Row gap={4}><Icon name="star" size={12} tone="soft" /><T size="xs" tone="soft">Case study</T></Row>}
        </Row>
        <Drop bare width={210} hint={`Move ${t.title}`} label={<View style={styles.dots}><Icon name="more-horizontal" size={18} tone="soft" /></View>} menu={(close) => <>
          <MenuLabel>Move to</MenuLabel>
          {COLUMNS.map((c) => <MenuItem key={c} selected={c === t.column} onPress={() => { close(); if (c !== t.column) onMove(c); }}>{COLUMN_NAME[c]}</MenuItem>)}
          {!first && <MenuItem icon="arrow-up" onPress={() => { close(); onStep(-1); }}>Up</MenuItem>}
          {!last && <MenuItem icon="arrow-down" onPress={() => { close(); onStep(1); }}>Down</MenuItem>}
          {t.column === 'done' && !featured && <MenuItem icon="star" onPress={() => { close(); onFeature(); }}>Put on the case study</MenuItem>}
        </>} />
      </View>
    </View>
  );
}

function AddCard({ column, onAdd }: { column: Column; onAdd: (title: string) => Promise<boolean> }) {
  const theme = useTheme(), [text, setText] = useState(''), [busy, setBusy] = useState(false);
  const add = async () => { const title = text.trim(); if (!title || busy) return; setBusy(true); if (await onAdd(title)) setText(''); setBusy(false); };
  return (
    <View style={[styles.add, { borderColor: theme.edge }]}>
      <Icon name="plus" size={14} tone="soft" />
      <TextInput value={text} onChangeText={setText} onSubmitEditing={add} submitBehavior="submit" maxLength={200} placeholder="Add a card" placeholderTextColor={theme.textSecondary} accessibilityLabel={`Add a card to ${COLUMN_NAME[column]}`} style={[styles.addText, { color: theme.text }]} />
      {text.trim() !== '' && <Pressable onPress={add} accessibilityRole="button" accessibilityLabel="Add this card" hitSlop={8}><Icon name="corner-down-left" size={15} /></Pressable>}
    </View>
  );
}

/** Offered when a card reaches Done. The words are the person's to change, and nothing is saved until they say so. */
function Finished({ task, featured, onLog, onFeature, onClose }: { task: Task; featured: boolean; onLog: (text: string) => Promise<boolean>; onFeature: () => void; onClose: () => void }) {
  const [text, setText] = useState(task.title), [writing, setWriting] = useState(false), [state, setState] = useState<'idle' | 'busy' | 'saved' | 'failed'>('idle');
  const save = async () => { setState('busy'); setState((await onLog(text.trim())) ? 'saved' : 'failed'); };
  return (
    <Card>
      <Row style={styles.between}><T bold style={styles.flex}>Done: {task.title}</T><Button quiet onPress={onClose}>{state === 'saved' || featured ? 'Close' : 'Not now'}</Button></Row>
      {state === 'saved' ? <><Done>It is in your log.</Done>{!featured && <Row><Button quiet icon="star" onPress={onFeature}>Put it on the case study</Button></Row>}</> : writing ? <>
        <Field label="What you did" tall value={text} onChangeText={setText} maxLength={2000} autoFocus hint="A figure helps, if you have one: how much, how many, how long." />
        {state === 'failed' && <Warn>That did not save. Try again.</Warn>}
        <Row><Button disabled={!text.trim() || state === 'busy'} onPress={save}>{state === 'busy' ? 'Saving.' : 'Save to your log'}</Button></Row>
      </> : <Row><Button icon="edit-3" onPress={() => setWriting(true)}>Write it in your log</Button>{!featured && <Button quiet icon="star" onPress={onFeature}>Put it on the case study</Button>}</Row>}
      {featured && <T size="sm" tone="soft">It is a feature on the case study now.</T>}
    </Card>
  );
}

export function PlanBoard({ full, canUpload, onChanged }: { full: ProjectFull; canUpload: boolean; /** The project itself changed: a card went on its case study. */ onChanged: () => void }) {
  const p = full.project, theme = useTheme(), wide = useWide(1000), plan = useProjectPlan(), work = useWorkData(), store = useStore();
  const { data, setData, loading, error, reload } = useLoad(() => plan.tasks(p.id), `tasks ${p.id}`);
  const [openId, setOpenId] = useState(''), [doneId, setDoneId] = useState(''), [at, setAt] = useState<Column>('building'), [problem, setProblem] = useState<string | null>(null);
  const [dragId, setDragId] = useState(''), [over, setOver] = useState(''), held = useRef('');
  // An entry just written from a card: once it is on the list, the card points at it.
  const [toLink, setToLink] = useState<{ taskId: string; text: string; before: string } | null>(null);
  const newest = store.entries[0];
  useEffect(() => {
    if (!toLink || !newest || newest.id === toLink.before || newest.text !== toLink.text) return;
    const task = data?.find((t) => t.id === toLink.taskId);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the link is made once
    setToLink(null);
    if (task && task.entryIds.length < 10) plan.save({ projectId: task.projectId, id: task.id, entryIds: [...task.entryIds, newest.id] }).then((one) => setData((all) => (all ?? []).map((t) => (t.id === one.id ? one : t))), () => {});
  }, [toLink, newest, data, plan, setData]);
  if (loading && !data) return <Notice loading shape="cards">Loading the plan.</Notice>;
  if (!data) return <Notice error={error} onRetry={reload} />;

  const put = (one: Task) => setData((all) => { const list = all ?? []; return list.some((t) => t.id === one.id) ? list.map((t) => (t.id === one.id ? one : t)) : [...list, one]; });
  const save = async (change: TaskDraft) => { try { const one = await plan.save(change), was = data.find((t) => t.id === one.id); put(one); if (one.column === 'done' && was?.column !== 'done' && was) setDoneId(one.id); return null; } catch (e) { return lineOf(e); } };
  /** Shown moved at once, and put back when it could not be saved. */
  const move = async (task: Task, column: Column, order: number) => {
    setProblem(null); put({ ...task, column, order });
    const said = await save({ projectId: p.id, id: task.id, column, order });
    if (said) { setProblem(said); put(task); }
  };
  const drag: Drag = {
    start: (id) => { held.current = id; setDragId(id); }, over: (where) => setOver((was) => (was === where ? was : where)), end: () => { held.current = ''; setDragId(''); setOver(''); },
    drop: (column, beforeId) => { const task = data.find((t) => t.id === held.current); drag.end(); if (task && task.id !== beforeId) move(task, column, orderFor(data, column, task.id, beforeId)); },
  };
  const step = (task: Task, by: 1 | -1) => { const list = inColumn(data, task.column), i = list.findIndex((t) => t.id === task.id); move(task, task.column, orderFor(data, task.column, task.id, by < 0 ? list[i - 1]?.id : list[i + 2]?.id)); };
  const add = (column: Column) => async (title: string) => { const said = await save({ projectId: p.id, title, column }); setProblem(said); return !said; };
  const isFeature = (t: Task) => p.featureList.some((f) => f.taskId === t.id);
  const feature = async (t: Task) => {
    setProblem(null);
    if (p.featureList.length >= MAX_FEATURES) return setProblem(`The case study holds up to ${MAX_FEATURES} features. Take one off first.`);
    const shot = t.pictures[0], there = p.images.some((i) => i.fileId === shot?.fileId), fits = !!shot && (there || p.images.length < 12);
    const same = p.featureList.find((f) => f.text.toLowerCase() === t.title.toLowerCase()), one = { text: t.title, fileId: fits ? shot.fileId : same?.fileId ?? '', taskId: t.id };
    const out = await work.saveProject({ id: p.id, features: same ? p.featureList.map((f) => (f === same ? one : f)) : [...p.featureList, one],
      ...(fits && !there ? { images: [...p.images.map(({ fileId, caption }) => ({ fileId, caption })), { fileId: shot.fileId, caption: shot.caption }] } : {}) });
    if (typeof out === 'string') return setProblem(out);
    track('project_card_featured', { with_picture: fits });
    onChanged();
  };
  const log = async (t: Task, text: string) => { const before = newest?.id ?? '', ok = await store.add(text, 'shipped', [], p.name, false, { projectId: p.id }); if (ok) setToLink({ taskId: t.id, text, before }); return ok; };

  const done = data.filter((t) => t.column === 'done').length, open = data.find((t) => t.id === openId), finished = data.find((t) => t.id === doneId);
  const mine = store.entries.filter((e) => e.projectId === p.id || e.project === p.name), entries = [...mine, ...store.entries.filter((e) => !mine.includes(e))];
  const cards = (c: Column) => { const list = inColumn(data, c); return list.map((t, i) => (
    <TaskCard key={t.id} task={t} featured={isFeature(t)} lifted={dragId === t.id} over={over === t.id && dragId !== t.id} drag={drag} first={i === 0} last={i === list.length - 1}
      onOpen={() => setOpenId(t.id)} onMove={(to) => move(t, to, orderFor(data, to, t.id))} onStep={(by) => step(t, by)} onFeature={() => feature(t)} />
  )); };
  return (
    <>
      <Row style={styles.between}>
        <T size="sm" tone="soft" style={styles.about}>Only you see this plan. A finished card can go on the case study when you say so.</T>
        {data.length > 0 && <View style={styles.progress}><T size="sm">{done} of {data.length} done</T><Progress value={done / data.length} /></View>}
      </Row>
      {!full.company?.confidential && <Row><SuggestCards projectId={p.id} titles={data.map((t) => t.title)} onAdd={(card) => save({ ...card, projectId: p.id })} /></Row>}
      {problem && <Warn>{problem}</Warn>}
      {finished && <Finished key={finished.id} task={finished} featured={isFeature(finished)} onLog={(text) => log(finished, text)} onFeature={() => feature(finished)} onClose={() => setDoneId('')} />}
      {wide ? (
        <View style={styles.board}>
          {COLUMNS.map((c) => (
            <View key={c} ref={laneGrip(c, drag)} style={[styles.lane, { backgroundColor: theme.backgroundSelected, borderColor: over === c ? Brand.orange : 'transparent' }]}>
              <Row style={styles.between}><Row gap={6}><View style={[styles.dot, { backgroundColor: TONE[c] }]} /><T size="sm" bold accessibilityRole="header">{COLUMN_NAME[c]}</T></Row><T size="sm" tone="soft">{inColumn(data, c).length}</T></Row>
              {cards(c)}
              <AddCard column={c} onAdd={add(c)} />
            </View>
          ))}
        </View>
      ) : <>
        <Choice label="Show" options={COLUMNS} names={(c) => `${COLUMN_NAME[c]} ${inColumn(data, c).length}`} value={at} onChange={(c) => { if (c) setAt(c); }} />
        {cards(at)}
        <AddCard column={at} onAdd={add(at)} />
      </>}
      {p.status === 'idea' && data.some((t) => t.column === 'building') && <Row><Pill icon="play" onPress={async () => { const out = await work.saveProject({ id: p.id, status: 'building', start: p.start || today().slice(0, 7) }); if (typeof out === 'string') setProblem(out); else onChanged(); }}>You are building it now. Mark the project as ongoing</Pill></Row>}
      {open && <TaskSheet key={open.id} task={open} entries={entries} canUpload={canUpload} featured={isFeature(open)} onClose={() => setOpenId('')} onSave={save} onFeature={() => { setOpenId(''); feature(open); }}
        onRemove={async () => { try { await plan.remove(p.id, open.id); setOpenId(''); setData((all) => (all ?? []).filter((t) => t.id !== open.id)); return null; } catch (e) { return lineOf(e); } }} />}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  between: { justifyContent: 'space-between', gap: Spacing.three },
  about: { flexGrow: 1, flexShrink: 1, flexBasis: 280, minWidth: 0 },
  progress: { width: 180, gap: 5 },
  board: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two + 2 },
  lane: { flex: 1, minWidth: 0, gap: Spacing.two, borderRadius: Radius.card, borderWidth: 1.5, padding: Spacing.two, minHeight: 220 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  card: { borderWidth: 1, borderRadius: Radius.control, overflow: 'hidden', ...({ cursor: 'grab' } as object) },
  lifted: { opacity: 0.45 },
  shot: { width: '100%', height: 92 },
  words: { gap: 3, paddingHorizontal: Spacing.two + 4, paddingTop: Spacing.two + 2 },
  foot: { flexDirection: 'row', alignItems: 'center', paddingLeft: Spacing.two + 4, paddingRight: 4, paddingBottom: 2, minHeight: 34 },
  dots: { width: 32, height: 28, alignItems: 'center', justifyContent: 'center' },
  add: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderWidth: 1, borderStyle: 'dashed', borderRadius: Radius.control, paddingHorizontal: Spacing.two + 2 },
  addText: { flex: 1, minWidth: 0, paddingVertical: Spacing.two, fontSize: 14.5, ...({ outlineStyle: 'none' } as object) },
});
