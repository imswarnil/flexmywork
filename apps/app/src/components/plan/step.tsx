// One step of a plan: a tick, its day, why it is there, how far it is when we can count it, and a menu to change it.
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { DateField, dateLabel } from '@/components/date-field';
import { FormBar } from '@/components/forms';
import { Icon, type IconName } from '@/components/icon';
import { Drop, MenuItem } from '@/components/popover';
import { Button, Field, Progress, Row, T, Tick } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { daysTo, type PlanStep } from '@/data/journey';
import { useTheme } from '@/hooks/use-theme';

/** Where a measured step is done, the words on its button, and what is counted. */
const GO: Record<string, { href: Href; act: string; unit: (n: number) => string; icon: IconName }> = {
  entries: { href: '/log', act: 'Write an entry', unit: () => 'entries since you started', icon: 'edit-3' },
  numbers: { href: '/log', act: 'Open your log', unit: () => 'entries with a number', icon: 'edit-3' },
  skill: { href: '/log', act: 'Log it', unit: () => 'entries that show it', icon: 'edit-3' },
  'learn-done': { href: '/learn', act: 'Open Upskill', unit: () => 'finished', icon: 'trending-up' },
  role: { href: { pathname: '/you', params: { view: 'account', field: 'targetRole' } }, act: 'Set the role', unit: () => 'set', icon: 'user' },
  resume: { href: '/resume', act: 'Open resumes', unit: () => 'saved', icon: 'file-text' },
  'resume-for-job': { href: '/resume', act: 'Open resumes', unit: () => 'made for a job', icon: 'file-text' },
  follow: { href: { pathname: '/jobs', params: { view: 'companies' } }, act: 'Follow a company', unit: () => 'followed', icon: 'briefcase' },
  saved: { href: { pathname: '/jobs', params: { view: 'openings' } }, act: 'Find openings', unit: () => 'saved', icon: 'target' },
  applied: { href: { pathname: '/jobs', params: { view: 'applications' } }, act: 'Open applications', unit: () => 'sent since you started', icon: 'send' },
  interview: { href: { pathname: '/jobs', params: { view: 'applications' } }, act: 'Open applications', unit: () => 'reached', icon: 'mic' },
  ready: { href: '/prepare', act: 'Practise', unit: () => 'answers ready', icon: 'mic' },
  projects: { href: '/projects', act: 'Open projects', unit: () => 'written up', icon: 'layers' },
  site: { href: '/website', act: 'Open your website', unit: () => 'published', icon: 'globe' },
};
export const dueWords = (due?: string) => {
  if (!due) return '';
  const n = daysTo(due);
  return n < 0 ? `${-n} ${n === -1 ? 'day' : 'days'} late` : n === 0 ? 'today' : n === 1 ? 'tomorrow' : n <= 14 ? `in ${n} days` : dateLabel(due);
};

type Props = { step: PlanStep; first?: boolean; last?: boolean; brief?: boolean; onTick: (done: boolean) => void; onChange?: (patch: Partial<PlanStep>) => Promise<string | null>; onRemove?: () => void; onMove?: (by: -1 | 1) => void };
export function StepRow({ step: s, brief, onTick, onChange, onRemove, onMove, first, last }: Props) {
  const theme = useTheme();
  const router = useRouter();
  const [edit, setEdit] = useState<{ text: string; due: string; note: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const go = s.measure ? GO[s.measure.by] : undefined, late = !s.done && !!s.due && daysTo(s.due) < 0;
  if (edit && onChange) return (
    <View style={[styles.edit, { borderColor: theme.line }]}>
      <Field label="Step" value={edit.text} onChangeText={(text) => setEdit({ ...edit, text })} maxLength={200} autoFocus />
      <Field label="Note" value={edit.note} onChangeText={(note) => setEdit({ ...edit, note })} maxLength={500} tall placeholder="A link, a name, what you found out" />
      <DateField label="By" value={edit.due} onChange={(due) => setEdit({ ...edit, due })} emptyLabel="No day" />
      <FormBar saving={saving} problem={problem} onCancel={() => setEdit(null)} onSave={async () => {
        if (!edit.text.trim()) return setProblem('A step needs some words.');
        setSaving(true);
        const said = await onChange({ text: edit.text.trim(), due: edit.due, note: edit.note.trim() });
        setSaving(false); setProblem(said);
        if (!said) setEdit(null);
      }} />
    </View>
  );
  return (
    <View style={styles.row}>
      <View style={styles.tick}><Tick on={s.done} onChange={onTick} label={s.text}><View style={styles.words}>
        <T bold={!s.done} tone={s.done ? 'soft' : 'text'} style={s.done && styles.done}>{s.text}</T>
        {!s.done && !!s.note && <T size="sm" tone="soft">{s.note}</T>}
      </View></Tick>
      {!s.done && s.measure && s.measure.need > 1 && (
        <View style={styles.measure}><View style={styles.bar}><Progress value={(s.now ?? 0) / s.measure.need} color={Brand.teal} /></View><T size="xs" tone="soft">{s.now ?? 0} of {s.measure.need} {go?.unit(s.measure.need)}</T></View>
      )}</View>
      <Row gap={Spacing.two} style={styles.end}>
        {s.due && !s.done ? <Row gap={4}><Icon name="calendar" size={13} color={late ? theme.warnText : undefined} tone="soft" /><T size="xs" tone="soft" style={late && { color: theme.warnText }}>{dueWords(s.due)}</T></Row>
          : s.done && s.doneAt ? <T size="xs" tone="soft">{dateLabel(s.doneAt.slice(0, 10))}</T> : null}
        {!s.done && go && (brief || late) && <Button quiet icon={go.icon} onPress={() => router.navigate(go.href)}>{go.act}</Button>}
        {onChange && <Drop bare hint={`Change ${s.text}`} width={210} label={<View style={styles.dots}><Icon name="more-horizontal" size={18} tone="soft" /></View>} menu={(close) => <>
          {go && !s.done && <MenuItem icon={go.icon} onPress={() => { close(); router.navigate(go.href); }}>{go.act}</MenuItem>}
          <MenuItem icon="edit-2" onPress={() => { close(); setEdit({ text: s.text, due: s.due ?? '', note: s.note ?? '' }); }}>Change it</MenuItem>
          {!first && <MenuItem icon="arrow-up" onPress={() => { close(); onMove?.(-1); }}>Move up</MenuItem>}
          {!last && <MenuItem icon="arrow-down" onPress={() => { close(); onMove?.(1); }}>Move down</MenuItem>}
          <MenuItem icon="trash-2" danger onPress={() => { close(); onRemove?.(); }}>Not for me</MenuItem>
        </>} />}
      </Row>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: Spacing.two, paddingVertical: Spacing.two },
  tick: { flexGrow: 1, flexShrink: 1, flexBasis: 280, gap: Spacing.one },
  words: { flex: 1, minWidth: 0, gap: 1 },
  done: { textDecorationLine: 'line-through' },
  measure: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingLeft: 30 },
  bar: { width: 120 },
  dots: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  end: { flexWrap: 'nowrap', minHeight: 32, marginLeft: 'auto' },
  edit: { gap: Spacing.two + 4, borderWidth: 1, borderRadius: 12, padding: Spacing.three, marginVertical: Spacing.two },
});
