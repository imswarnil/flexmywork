// The resume editor: sections on the left, the text of the chosen section in the middle, the page
// on the right. Every bullet under a job names the log entry it came from. Nothing is saved yet.
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Button, Card, Field, Label, Pill, Row, Segmented, T, Toggle, useWide } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { ACCENTS, DRAFT, PAIRS, PROJECT_INFO, SECTIONS, STRONG, THEMES, VERSIONS, WORK, companyOf, shortDay, type Draft, type SectionName } from '@/data/sample';
import { useStore } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';

import { LAYOUTS, ResumePage, type Design } from './resume-page';

const WRITTEN = Object.fromEntries(DRAFT.experience.flatMap((j) => j.bullets).map((b) => [b.from, b.text]));
const HINT: Record<SectionName, string> = {
  Summary: 'Two or three lines on what you do best.',
  Experience: 'Each line comes from an entry in your log. Edit the words, remove a line, or add one from the entries that match.',
  Projects: 'Work worth its own heading. Add from your projects or write one.',
  Skills: 'Separate skills with commas.',
  Education: 'One line for each.',
  Certificates: 'One line for each.',
};

export function useEditor() {
  const [draft, setDraft] = useState<Draft>(DRAFT);
  const [order, setOrder] = useState<SectionName[]>([...SECTIONS]);
  const [hidden, setHidden] = useState<SectionName[]>([]);
  const [section, setSection] = useState<SectionName>('Experience');
  const [design, setDesign] = useState<Design>({ look: 'Classic', layout: 'One column', accent: ACCENTS[1], pair: 'Clean', sources: true });
  const [full, setFull] = useState(false);
  return { draft, setDraft, order, setOrder, hidden, setHidden, section, setSection, design, setDesign, full, setFull };
}
export type Editor = ReturnType<typeof useEditor>;

function SectionList({ ed }: { ed: Editor }) {
  const theme = useTheme();
  const { order, hidden, section } = ed;
  const move = (i: number, by: number) => {
    const to = i + by;
    if (to < 0 || to >= order.length) return;
    const next = [...order];
    [next[i], next[to]] = [next[to], next[i]];
    ed.setOrder(next);
  };
  return (
    <Card>
      <Label>Sections</Label>
      <View style={styles.list}>
        {order.map((s, i) => {
          const off = hidden.includes(s);
          return (
            <Pressable key={s} onPress={() => ed.setSection(s)} accessibilityRole="button" accessibilityLabel={`Edit ${s}`} style={[styles.item, s === section && { backgroundColor: theme.backgroundSelected }]}>
              <T size="sm" bold={s === section} tone={off ? 'soft' : 'text'} style={styles.flex} numberOfLines={1}>{s}</T>
              <Pill onPress={() => move(i, -1)}>↑</Pill>
              <Pill onPress={() => move(i, 1)}>↓</Pill>
              <Pill selected={!off} onPress={() => ed.setHidden(off ? hidden.filter((h) => h !== s) : [...hidden, s])}>{off ? 'Off' : 'On'}</Pill>
            </Pressable>
          );
        })}
      </View>
      <T size="xs" tone="soft">Arrows change the order on the page. Off keeps the text but leaves it out.</T>
    </Card>
  );
}

function DesignCard({ ed }: { ed: Editor }) {
  const theme = useTheme();
  const { design } = ed;
  const set = (patch: Partial<Design>) => ed.setDesign({ ...design, ...patch });
  return (
    <Card>
      <Label>Design</Label>
      <T size="sm" tone="soft">Theme</T>
      <Row>{THEMES.map((t) => <Pill key={t} selected={design.look === t} onPress={() => set({ look: t })}>{t}</Pill>)}</Row>
      <T size="sm" tone="soft">Layout</T>
      <Segmented options={LAYOUTS} value={design.layout} onChange={(layout) => set({ layout })} />
      <T size="sm" tone="soft">Colour</T>
      <Row>{ACCENTS.map((c) => <Pressable key={c} onPress={() => set({ accent: c })} accessibilityRole="button" accessibilityLabel={`Colour ${c}`} style={[styles.swatch, { backgroundColor: c, borderColor: c === design.accent ? theme.text : 'transparent' }]} />)}</Row>
      <T size="sm" tone="soft">Fonts</T>
      <Row>{PAIRS.map((p) => <Pill key={p} selected={design.pair === p} onPress={() => set({ pair: p })}>{p}</Pill>)}</Row>
      <Toggle on={design.sources} onChange={(sources) => set({ sources })}>Show where each line came from (not printed)</Toggle>
    </Card>
  );
}

function Experience({ ed }: { ed: Editor }) {
  const theme = useTheme();
  const { entries } = useStore();
  const { draft } = ed;
  const used = draft.experience.flatMap((j) => j.bullets.map((b) => b.from));
  const setJob = (j: number, patch: Partial<Draft['experience'][number]>) => ed.setDraft({ ...draft, experience: draft.experience.map((job, i) => (i === j ? { ...job, ...patch } : job)) });
  return (
    <>
      {draft.experience.map((job, j) => {
        const mine = entries.filter((e) => companyOf(e.project) === job.work && e.kind !== 'learned');
        const free = mine.filter((e) => !e.sensitive && !used.includes(e.id));
        const locked = mine.filter((e) => e.sensitive).length;
        const confidential = WORK.find((w) => w.name === job.work)?.confidential;
        return (
          <View key={job.work} style={[styles.job, { borderColor: theme.line }]}>
            <Row style={styles.top}>
              <Field label="Role and company" value={job.title} onChangeText={(title) => setJob(j, { title })} box={styles.grow} />
              <Field label="Years" value={job.years} onChangeText={(years) => setJob(j, { years })} box={styles.years} />
            </Row>
            {confidential && <T size="xs" tone="soft">🔒 {job.work} is confidential, so it is written as a description and never by name.</T>}
            {job.bullets.map((b, k) => {
              const e = entries.find((x) => x.id === b.from);
              return (
                <View key={b.from} style={styles.line}>
                  <Field tall accessibilityLabel={`Line ${k + 1}`} value={b.text} onChangeText={(text) => setJob(j, { bullets: job.bullets.map((x) => (x.from === b.from ? { ...x, text } : x)) })} style={styles.short} />
                  <Row style={styles.nowrap}>
                    <T size="xs" tone="soft" style={styles.flex} numberOfLines={2}>✎ From your entry of {e ? shortDay(e.daysAgo) : 'an earlier day'}: {e?.text}</T>
                    <Pill onPress={() => setJob(j, { bullets: job.bullets.filter((x) => x.from !== b.from) })}>Remove</Pill>
                  </Row>
                </View>
              );
            })}
            {job.bullets.length === 0 && <T size="sm" tone="soft">No lines yet. Add one from the entries below.</T>}
            <Label>Add from your log</Label>
            {free.map((e) => (
              <Row key={e.id} style={styles.nowrap}>
                <T size="sm" style={styles.flex}>{e.text} <T size="xs" tone="soft">{shortDay(e.daysAgo)}</T></T>
                <Pill dot={Brand.teal} onPress={() => setJob(j, { bullets: [...job.bullets, { text: WRITTEN[e.id] ?? e.text, from: e.id }] })}>Add</Pill>
              </Row>
            ))}
            {free.length === 0 && <T size="sm" tone="soft">Every matching entry is already on the page.</T>}
            {locked > 0 && <T size="xs" tone="soft">{locked} private {locked === 1 ? 'entry is' : 'entries are'} not offered here.</T>}
          </View>
        );
      })}
    </>
  );
}

function Projects({ ed }: { ed: Editor }) {
  const { draft } = ed;
  const set = (projects: Draft['projects']) => ed.setDraft({ ...draft, projects });
  const more = PROJECT_INFO.filter((p) => !WORK.find((w) => w.name === p.company)?.confidential && !draft.projects.some((x) => x.name === p.name));
  return (
    <>
      {draft.projects.map((p, i) => (
        <View key={i} style={styles.line}>
          <Field label="Name" value={p.name} onChangeText={(name) => set(draft.projects.map((x, k) => (k === i ? { ...x, name } : x)))} />
          <Field label="What it is, in a line or two" tall value={p.what} onChangeText={(what) => set(draft.projects.map((x, k) => (k === i ? { ...x, what } : x)))} style={styles.short} />
          <Row><Pill onPress={() => set(draft.projects.filter((_, k) => k !== i))}>Remove</Pill></Row>
        </View>
      ))}
      <Label>Add from your projects</Label>
      <Row>
        {more.map((p) => <Pill key={p.name} dot={Brand.teal} onPress={() => set([...draft.projects, { name: p.name, what: p.what }])}>{p.name}</Pill>)}
        <Pill onPress={() => set([...draft.projects, { name: 'New project', what: '' }])}>+ Write one</Pill>
      </Row>
    </>
  );
}

function Content({ ed }: { ed: Editor }) {
  const { draft, section } = ed;
  const set = (patch: Partial<Draft>) => ed.setDraft({ ...draft, ...patch });
  const have = draft.skills.toLowerCase();
  const suggest = STRONG.map(([name]) => name).filter((s) => !have.includes(s.toLowerCase()));
  return (
    <Card>
      <Row style={styles.between}><T size="lg" bold>{section}</T>{ed.hidden.includes(section) && <Pill dot={Brand.sun}>Off, not on the page</Pill>}</Row>
      <T size="sm" tone="soft">{HINT[section]}</T>
      {section === 'Summary' && <>
        <Field tall accessibilityLabel="Summary" value={draft.summary} onChangeText={(summary) => set({ summary })} />
        <T size="xs" tone="soft">{draft.summary.trim().split(/\s+/).filter(Boolean).length} words</T>
      </>}
      {section === 'Experience' && <Experience ed={ed} />}
      {section === 'Projects' && <Projects ed={ed} />}
      {section === 'Skills' && <>
        <Field tall accessibilityLabel="Skills" value={draft.skills} onChangeText={(skills) => set({ skills })} />
        {suggest.length > 0 && <><Label>Shown in your log, not listed yet</Label><Row>{suggest.map((s) => <Pill key={s} dot={Brand.orange} onPress={() => set({ skills: draft.skills.trim() ? `${draft.skills.trim().replace(/,$/, '')}, ${s}` : s })}>+ {s}</Pill>)}</Row></>}
      </>}
      {section === 'Education' && <Field tall accessibilityLabel="Education" value={draft.education} onChangeText={(education) => set({ education })} />}
      {section === 'Certificates' && <Field tall accessibilityLabel="Certificates" value={draft.certificates} onChangeText={(certificates) => set({ certificates })} />}
    </Card>
  );
}

/** The three panes. In full screen each pane scrolls on its own and the page title is gone. */
export function ResumeEditor({ ed, version, setVersion, top }: { ed: Editor; version: string; setVersion: (id: string) => void; top?: ReactNode }) {
  const theme = useTheme();
  const wide = useWide();
  const { entries } = useStore();
  const { full, design } = ed;
  const v = VERSIONS.find((x) => x.id === version)!;
  const day = (id: string) => { const e = entries.find((x) => x.id === id); return e ? shortDay(e.daysAgo) : 'an earlier day'; };
  const own = full && wide;
  const pane = (width: object, children: ReactNode) => own
    ? <ScrollView style={width} contentContainerStyle={[styles.pane, styles.own]}>{children}</ScrollView>
    : <View style={[wide && width, styles.pane]}>{children}</View>;
  const panes = (
    <View style={[styles.panes, !wide && styles.stack, own && styles.fill]}>
      {pane(styles.left, <><SectionList ed={ed} /><DesignCard ed={ed} /></>)}
      {pane(styles.mid, <Content ed={ed} />)}
      {pane(styles.right, (
        <View style={[styles.canvas, { backgroundColor: theme.backgroundSelected, borderColor: theme.line }]}>
          <ResumePage draft={ed.draft} order={ed.order.filter((s) => !ed.hidden.includes(s))} design={design} day={day} />
        </View>
      ))}
    </View>
  );
  const bar = (
    <Row style={styles.between}>
      <Row>
        {VERSIONS.map((x) => <Pill key={x.id} selected={x.id === version} dot={x.match >= 75 ? Brand.teal : x.match > 0 ? Brand.sun : undefined} onPress={() => setVersion(x.id)}>{x.name}</Pill>)}
        <T size="xs" tone="soft">{v.forJob} · {design.look}, {design.layout.toLowerCase()}{v.match > 0 ? ` · ${v.match}% found in your log` : ''}</T>
      </Row>
      <Row>
        {full && <Button quiet>Download PDF</Button>}
        <Button quiet onPress={() => ed.setFull(!full)}>{full ? 'Leave full screen' : 'Full screen'}</Button>
      </Row>
    </Row>
  );
  if (!full) return <>{top}{bar}{panes}</>;
  return (
    <View style={styles.screen}>
      <View style={[styles.bar, { borderColor: theme.line }]}>{bar}</View>
      {own ? panes : <ScrollView contentContainerStyle={styles.narrow}>{panes}</ScrollView>}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  grow: { flexGrow: 1, minWidth: 180 },
  years: { width: 130 },
  short: { minHeight: 76 },
  between: { justifyContent: 'space-between', gap: Spacing.three },
  nowrap: { flexWrap: 'nowrap', alignItems: 'flex-start' },
  top: { alignItems: 'flex-end' },
  list: { gap: 2 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: Spacing.two, borderRadius: 10 },
  swatch: { width: 26, height: 26, borderRadius: 13, borderWidth: 2 },
  job: { borderWidth: 1, borderRadius: 14, padding: Spacing.three, gap: Spacing.two + 2 },
  line: { gap: 6 },
  screen: { flex: 1 },
  bar: { paddingVertical: Spacing.two + 2, paddingHorizontal: Spacing.three, borderBottomWidth: 1 },
  panes: { flexDirection: 'row', gap: Spacing.three, alignItems: 'flex-start' },
  stack: { flexDirection: 'column', alignItems: 'stretch' },
  fill: { flex: 1, minHeight: 0, alignItems: 'stretch', paddingHorizontal: Spacing.three },
  pane: { gap: Spacing.three },
  own: { paddingVertical: Spacing.three },
  left: { width: 290, flexGrow: 0 },
  mid: { flex: 1, minWidth: 0 },
  right: { flex: 1.15, minWidth: 0 },
  canvas: { borderWidth: 1, borderRadius: 18, padding: Spacing.three, alignItems: 'center' },
  narrow: { padding: Spacing.three },
});
