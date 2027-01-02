// "Write it from my log": the story of one project, suggested from the entries filed under it (services/app/src/writer-tasks.mjs,
// `story`). Everything is shown first with a tick beside it; only what stays ticked is saved, and only by the button. Figures under
// Results are never filled in. What the log does not show comes back as a question.
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { SeePro } from '@/components/billing/see-pro';
import { Icon } from '@/components/icon';
import { Sheet } from '@/components/popover';
import { Button, Card, Label, Notice, Pill, Progress, Row, T, Warn } from '@/components/ui';
import { FirstTime, Spent, useWriting } from '@/components/writer/improve';
import { Radius, Spacing } from '@/constants/theme';
import type { Project, ProjectDraft } from '@/data/live';
import { useWorkData } from '@/data/next';
import { saidYes, useWriter, type Given, type Said } from '@/data/writer';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';

import type { Part } from './editor';
import { MAX_FEATURES } from './features';

const MAX_STEPS = 12;
/** The parts of a story and where each is written. */
export const told = (p: Project): [string, Part, boolean][] => [
  ['Problem', 'Problem', !!p.problem], ['Process', 'Process', p.highlights.length > 0], ['Features', 'Features', p.features.length > 0], ['Outcome', 'Outcome', !!p.outcome], ['A result in figures', 'Outcome', p.results.length > 0],
  ['Tools', 'Links and tools', p.tech.length > 0], ['A link', 'Links and tools', p.linkList.length > 0], ['Pictures', 'Pictures', p.images.length > 0],
];

type Line = { key: string; part: 'problem' | 'did' | 'features' | 'outcome' | 'learned'; said: Said; was: string };
const TITLE = { problem: 'The problem', did: 'What you did', features: 'Features', outcome: 'What changed', learned: 'What you learned' } as const;
const linesOf = (out: Given<'story'>, p: Project): Line[] => [
  ...(out.problem ? [{ key: 'problem', part: 'problem' as const, said: out.problem, was: p.problem }] : []), ...out.did.map((said, i) => ({ key: `did${i}`, part: 'did' as const, said, was: '' })), ...out.features.map((said, i) => ({ key: `features${i}`, part: 'features' as const, said, was: '' })),
  ...(out.outcome ? [{ key: 'outcome', part: 'outcome' as const, said: out.outcome, was: p.outcome }] : []), ...(out.learned ? [{ key: 'learned', part: 'learned' as const, said: out.learned, was: p.learned }] : []),
];

function Tick({ line, on, onPress }: { line: Line; on: boolean; onPress: () => void }) {
  const theme = useTheme(), n = line.said.from.length;
  return (
    <Pressable onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={line.said.text} style={[styles.pick, { borderColor: on ? theme.text : theme.line, backgroundColor: theme.raised }]}>
      <View style={[styles.box, { borderColor: on ? theme.text : theme.edge, backgroundColor: on ? theme.text : 'transparent' }]}>{on && <Icon name="check" size={13} color={theme.background} />}</View>
      <View style={styles.flex}>
        <T>{line.said.text}</T>
        <T size="xs" tone="soft">{n ? `From ${n === 1 ? 'one entry' : `${n} entries`} of yours` : 'From what you wrote here'}</T>
        {line.was !== '' && <T size="xs" tone="soft">Takes the place of: {line.was}</T>}
      </View>
    </Pressable>
  );
}

function Writing({ project: p, onSaved, onClose, onEdit }: { project: Project; onSaved: () => void; onClose: () => void; onEdit: (part: Part) => void }) {
  const work = useWorkData(), { out, busy, problem, run } = useWriting('story'), [ok, setOk] = useState(saidYes), first = useRef(false);
  const [off, setOff] = useState<Record<string, boolean>>({}), [saving, setSaving] = useState(false), [failed, setFailed] = useState<string | null>(null);
  const ask = () => { run({ id: p.id }); };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when it opens
  useEffect(() => { if (ok && !first.current) { first.current = true; ask(); } }, [ok]);
  const lines = out ? linesOf(out, p) : [];
  // What would take the place of the person's own words starts without a tick.
  const isOn = (l: Line) => (l.key in off ? !off[l.key] : l.was === ''), picked = lines.filter(isOn);
  const save = async () => {
    const of = (part: Line['part']) => picked.filter((l) => l.part === part).map((l) => l.said.text), change: ProjectDraft = { id: p.id, name: p.name };
    for (const part of ['problem', 'outcome', 'learned'] as const) if (of(part)[0]) change[part] = of(part)[0];
    if (of('did').length) { change.highlights = [...p.highlights, ...of('did')]; if (change.highlights.length > MAX_STEPS) return setFailed(`A project holds up to ${MAX_STEPS} steps. Untick a few.`); }
    if (of('features').length) { change.features = [...p.featureList, ...of('features').map((text) => ({ text }))]; if (change.features.length > MAX_FEATURES) return setFailed(`A project holds up to ${MAX_FEATURES} features. Untick a few.`); }
    setSaving(true); setFailed(null);
    const said = await work.saveProject(change);
    setSaving(false);
    if (typeof said === 'string') return setFailed(said);
    track('writing_taken', { task: 'story' });
    onSaved();
  };
  const foot = !ok ? undefined : (
    <View style={styles.stack}>
      {failed && <Warn>{failed}</Warn>}
      <Row>
        {lines.length > 0 && <Button icon="check" disabled={saving || busy || !picked.length} onPress={save}>{saving ? 'Saving.' : `Put ${picked.length} on the project`}</Button>}
        {problem && !busy && <Button quiet icon="refresh-cw" onPress={ask}>Try again</Button>}
        <Button quiet disabled={saving} onPress={onClose}>{lines.length ? 'Not now' : 'Close'}</Button>
      </Row>
      {out && !busy && <Spent used={out.credits} />}
    </View>
  );
  return (
    <Sheet open onClose={onClose} title="Write it from my log" icon="feather" width={640} foot={foot}>
      {!ok ? <View style={styles.pad}><FirstTime onYes={() => setOk(true)}><Button quiet onPress={onClose}>Not now</Button></FirstTime></View> : (
        <View style={[styles.stack, styles.pad]} accessibilityLiveRegion="polite">
          {busy && <><T tone="soft">Reading the entries of this project. This takes about 15 seconds.</T><Notice loading shape="rows">Writing the story.</Notice></>}
          {problem && <Warn>{problem}</Warn>}
          <SeePro when={problem} />
          {out && !busy && <>
            <T size="sm" tone="soft">From {out.read === out.of ? out.read : `${out.read} of ${out.of}`} entries. Personal ones are left out. Read each line and untick what is not right.</T>
            {(Object.keys(TITLE) as Line['part'][]).map((part) => { const list = lines.filter((l) => l.part === part); return list.length > 0 && (
              <View key={part} style={styles.part}><T bold>{TITLE[part]}</T>{list.map((l) => <Tick key={l.key} line={l} on={isOn(l)} onPress={() => setOff((o) => ({ ...o, [l.key]: isOn(l) }))} />)}</View>
            ); })}
            {out.ask.length > 0 && <View style={styles.part}><T bold>What would make it stronger</T>{out.ask.map((q) => <Row key={q} style={styles.question}><Icon name="help-circle" size={16} tone="soft" /><T style={styles.flex}>{q}</T></Row>)}<Row><Button quiet icon="edit-2" onPress={() => onEdit('Outcome')}>Answer in the outcome</Button></Row></View>}
          </>}
        </View>
      )}
    </Sheet>
  );
}

/** At the top of a project: how much of its story is there, what is missing, and the button that writes it from the log. */
export function StoryCard({ project: p, entries, hidden, onSaved, onEdit }: { project: Project; /** How many are filed under it. */ entries: number; hidden: boolean; onSaved: () => void; onEdit: (part: Part) => void }) {
  const { on, costs } = useWriter(), [open, setOpen] = useState(false);
  const parts = told(p), done = parts.filter(([, , there]) => there).length, missing = parts.filter(([, , there]) => !there), help = on && !hidden;
  if (!missing.length && !help) return null;
  return (
    <Card>
      <Row style={styles.between}><Label>{missing.length ? 'Its story so far' : 'The whole story is here'}</Label><T size="sm" tone="soft">{done} of {parts.length} parts</T></Row>
      <Progress value={done / parts.length} />
      {missing.length > 0 && <Row gap={6}><T size="sm" tone="soft">Still to add:</T>{missing.map(([words, part]) => <Pill key={words} icon="plus" onPress={() => onEdit(part)}>{words}</Pill>)}</Row>}
      {help && (entries < 2
        ? <T size="sm" tone="soft">File two entries of your log under this project, and we can write its story from them.</T>
        : <Row><Button icon="feather" quiet={!missing.length} onPress={() => setOpen(true)}>Write it from my log</Button><T size="xs" tone="soft">Uses up to {costs.story ?? 15} credits. You pick what is kept.</T></Row>)}
      {open && <Writing project={p} onClose={() => setOpen(false)} onSaved={() => { setOpen(false); onSaved(); }} onEdit={(part) => { setOpen(false); onEdit(part); }} />}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0, gap: 2 },
  between: { justifyContent: 'space-between' },
  pad: { padding: Spacing.three + 4 },
  stack: { gap: Spacing.three },
  part: { gap: Spacing.two },
  pick: { flexDirection: 'row', gap: Spacing.two + 4, borderWidth: 1, borderRadius: Radius.control, padding: Spacing.two + 4 },
  box: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', marginTop: 3 },
  question: { flexWrap: 'nowrap', alignItems: 'flex-start' },
});
