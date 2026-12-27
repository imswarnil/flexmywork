// The problem a project solved and what it changed: how a project shows them at its top, and the form where its person writes them.
// We never write one for them. What we do is point at their own entries that already hold a figure.
import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { IconButton } from '@/components/popover';
import { Button, Card, Field, Label, Pill, Row, T, useWide } from '@/components/ui';
import { Improve } from '@/components/writer/improve';
import { formStyles } from '@/components/forms';
import { Radius, Spacing } from '@/constants/theme';
import type { Project, ProjectResult } from '@/data/live';
import { dayLabel, type Entry } from '@/data/sample';
import { useTheme } from '@/hooks/use-theme';

export const MAX_RESULTS = 6;
export const blankResult = (entryId = ''): ProjectResult => ({ label: '', value: '', before: '', after: '', how: '', entryId });
const said = (r: ProjectResult) => [r.label, r.value, r.before, r.after, r.how].some((x) => x.trim());
/** What to save: empty rows dropped. Or a line that says what is missing. */
export function readyResults(all: ProjectResult[]): ProjectResult[] | string {
  const out = all.filter(said).map((r) => ({ label: r.label.trim(), value: r.after.trim() || r.before.trim() ? '' : r.value.trim(), before: r.before.trim(), after: r.after.trim(), how: r.how.trim(), entryId: r.entryId }));
  if (out.some((r) => !r.label)) return 'Say what was measured for each result.';
  if (out.some((r) => !r.value && !r.after)) return 'Each result needs a figure: one value, or a before and an after.';
  return out;
}

function Figure({ result: r }: { result: ProjectResult }) {
  const theme = useTheme();
  return (
    <View style={[styles.figure, { backgroundColor: theme.sunken }]}>
      <T size="xl" bold>{r.value || r.after}</T>
      {r.before !== '' && <T size="sm" tone="soft">from {r.before}</T>}
      <T size="sm" bold>{r.label}</T>
      {r.how !== '' && <T size="xs" tone="soft">{r.how}</T>}
      {r.entryId !== '' && <Row gap={5}><Icon name="link" size={12} tone="soft" /><T size="xs" tone="soft">Backed by an entry in your log</T></Row>}
    </View>
  );
}

/** At the top of a project. `onEdit` opens the form, with an entry as the proof of a new result when one was picked. */
export function ProblemAndResult({ project: p, figures, onEdit }: { project: Pick<Project, 'problem' | 'outcome' | 'results'>; figures: Entry[]; onEdit: (proof?: string) => void }) {
  const theme = useTheme(), wide = useWide(900);
  const used = new Set(p.results.map((r) => r.entryId)), open = p.results.length < MAX_RESULTS ? figures.filter((e) => !used.has(e.id)).slice(0, p.results.length ? 2 : 3) : [];
  const part = (label: string, text: string, ask: string) => (
    <View style={[styles.part, wide && styles.half]}>
      <Label>{label}</Label>
      {text ? <T>{text}</T> : <><T size="sm" tone="soft">{ask}</T><Row><Pill icon="plus" label={`Add: ${label}`} onPress={() => onEdit()}>Add it</Pill></Row></>}
    </View>
  );
  return (
    <Card style={styles.card}>
      <View style={[styles.two, wide && styles.side]}>
        {part('The problem', p.problem, 'Whose problem was it, and what did it cost them?')}
        {part('What changed', p.outcome, 'What is better now, in your own words?')}
      </View>
      {p.results.length > 0 && <View style={styles.figures}>{p.results.map((r, i) => <Figure key={i} result={r} />)}</View>}
      {open.length > 0 && (
        <View style={styles.part}>
          <T size="sm" bold>{open.length === 1 ? 'This entry of yours holds a figure' : 'These entries of yours hold a figure'}</T>
          {open.map((e) => (
            <View key={e.id} style={[styles.entry, { borderColor: theme.line }]}>
              <View style={styles.said}><T size="sm">{e.text}</T><T size="xs" tone="soft">{dayLabel(e.daysAgo)}{e.sensitive ? ' · Private' : ''}</T></View>
              <Button quiet icon="plus" label={`Make a result from: ${e.text.slice(0, 60)}`} onPress={() => onEdit(e.id)}>Make it a result</Button>
            </View>
          ))}
        </View>
      )}
      {open.length === 0 && p.results.length === 0 && <Row><Pill icon="bar-chart-2" onPress={() => onEdit()}>Add a result in figures</Pill></Row>}
    </Card>
  );
}

/** The two texts, the same in the first form and in the one that has everything. */
export function ProblemFields({ problem, outcome, place, onChange }: { problem: string; outcome: string; /** Its company and project, which say whether its words may be sent anywhere. */ place?: object; onChange: (patch: { problem?: string; outcome?: string }) => void }) {
  return <>
    <Field label="The problem" tall value={problem} onChangeText={(v) => onChange({ problem: v })} maxLength={1000} box={formStyles.whole} placeholder="Whose problem it was, and what it cost them" />
    <Improve back task="project" text={problem} body={{ ...place, field: 'problem' }} onUse={(v) => onChange({ problem: v })} />
    <Field label="What changed" tall value={outcome} onChangeText={(v) => onChange({ outcome: v })} maxLength={1000} box={formStyles.whole} placeholder="What is better now because of it" />
    <Improve back task="project" text={outcome} body={{ ...place, field: 'outcome' }} onUse={(v) => onChange({ outcome: v })} />
  </>;
}

export function ResultsEditor({ results, entries, onChange }: { results: ProjectResult[]; /** Theirs, to show the one behind a figure. */ entries: Entry[]; onChange: (results: ProjectResult[]) => void }) {
  const theme = useTheme();
  const set = (i: number, patch: Partial<ProjectResult>) => onChange(results.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  return (
    <View style={styles.part}>
      <T size="sm" style={styles.label}>Results in figures</T>
      <T size="sm" tone="soft">Up to {MAX_RESULTS}. Give a before and an after, or only the figure as it is now. We never add one for you.</T>
      {results.map((r, i) => {
        const proof = entries.find((e) => e.id === r.entryId);
        return (
          <View key={i} style={[styles.row, { borderColor: theme.line }]}>
            {r.entryId !== '' && (
              <View style={[styles.proof, { backgroundColor: theme.sunken }]}>
                <Icon name="link" size={14} tone="soft" />
                <T size="sm" style={styles.flex}>{proof?.text ?? 'Backed by an entry in your log.'}</T>
                <IconButton icon="x" size={28} tone="soft" label="Take the entry off this result" onPress={() => set(i, { entryId: '' })} />
              </View>
            )}
            <View style={formStyles.grid}>
              <Field label="What was measured" value={r.label} onChangeText={(label) => set(i, { label })} maxLength={80} placeholder="Like: Time to load the page" box={formStyles.whole} />
              <Field label="Before" value={r.before} onChangeText={(before) => set(i, { before })} maxLength={40} placeholder="Like: 4.1 s" box={formStyles.third} />
              <Field label={r.before.trim() ? 'After' : 'After, or the figure now'} value={r.after || r.value} onChangeText={(after) => set(i, { after, value: '' })} maxLength={40} placeholder="Like: 1.2 s" box={formStyles.third} />
              <Field label="How it was measured" value={r.how} onChangeText={(how) => set(i, { how })} maxLength={200} placeholder="Like: The median over a week" box={formStyles.whole} />
            </View>
            <Row><Pill icon="trash-2" label={`Remove result ${i + 1}`} onPress={() => onChange(results.filter((_, k) => k !== i))}>Remove</Pill></Row>
          </View>
        );
      })}
      {results.length < MAX_RESULTS && <Row><Button quiet icon="plus" onPress={() => onChange([...results, blankResult()])}>Add a result</Button></Row>}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0, gap: 2 },
  said: { flexGrow: 1, flexShrink: 1, flexBasis: 240, minWidth: 0, gap: 2 },
  card: { gap: Spacing.four },
  two: { gap: Spacing.four },
  side: { flexDirection: 'row' },
  half: { flex: 1, minWidth: 0 },
  part: { gap: Spacing.two },
  label: { fontWeight: 500 },
  figures: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two + 2 },
  figure: { flexGrow: 1, flexBasis: 170, maxWidth: 320, borderRadius: Radius.control, padding: Spacing.three, gap: 3 },
  entry: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two + 2, borderWidth: 1, borderRadius: Radius.control, padding: Spacing.two + 4 },
  row: { gap: Spacing.two + 2, borderWidth: 1, borderRadius: Radius.control, padding: Spacing.three },
  proof: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderRadius: Radius.control, paddingVertical: 6, paddingHorizontal: Spacing.two + 4 },
});
