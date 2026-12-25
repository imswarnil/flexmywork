// Projects in depth: what each one is, what you built in it, the technology and the skills it
// shows, and how many log entries stand behind it. Sample data; a project you add is not saved.
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, Check, Divider, Field, Label, Pill, Row, Screen, Segmented, Split, Stat, T , soonInLive } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { KIND, PROJECT_INFO, PROJECT_TYPES, WORK, shortDay, type Project } from '@/data/sample';
import { useStore } from '@/data/store';

const FILTERS = ['All', ...PROJECT_TYPES] as const;
const BLANK = { name: '', what: '', features: '', tech: '', skills: '', links: '', dates: '' };
const list = (text: string) => text.split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
const tone = (p: Project) => (p.type === 'Side project' ? Brand.sun : Brand.teal);

function Projects() {
  const router = useRouter();
  const { entries } = useStore();
  const { project } = useLocalSearchParams<{ project?: string }>();
  const [all, setAll] = useState(PROJECT_INFO);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All');
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(BLANK);
  const [type, setType] = useState<Project['type']>('Side project');
  const [company, setCompany] = useState('Personal');
  const open = (name?: string) => router.setParams({ project: name });
  const of = (name: string) => entries.filter((e) => e.project === name);
  const one = all.find((p) => p.name === project);
  const set = (patch: Partial<typeof BLANK>) => setForm({ ...form, ...patch });
  const save = () => {
    if (!form.name.trim()) return;
    setAll([{ name: form.name.trim(), company: type === 'Side project' ? 'Personal' : company, type, what: form.what.trim(), features: list(form.features), tech: list(form.tech), skills: list(form.skills), links: list(form.links), dates: form.dates.trim() || 'No dates yet' }, ...all]);
    setForm(BLANK); setAdding(false);
  };

  if (one) {
    const mine = of(one.name);
    const hidden = WORK.find((w) => w.name === one.company)?.confidential;
    return (
      <Screen title={one.name} lede={one.what} action={<Row><Button quiet onPress={() => open()}>← All projects</Button><Button quiet>Edit</Button></Row>}>
        <Row gap={Spacing.three}>
          <Stat label="Log entries" value={`${mine.length}`} note={mine.length ? `latest ${shortDay(Math.min(...mine.map((e) => e.daysAgo)))}` : 'none yet'} />
          <Stat label="Features built" value={`${one.features.length}`} />
          <Stat label="Technologies" value={`${one.tech.length}`} />
          <Stat label="Skills shown" value={`${one.skills.length}`} />
        </Row>
        <Split
          side={<>
            <Card>
              <Label>About</Label>
              <Row><Pill dot={tone(one)}>{one.type}</Pill><Pill>{one.company}</Pill></Row>
              <T size="sm" tone="soft">{one.dates}</T>
              {hidden && <T size="xs" tone="soft">🔒 {one.company} is confidential. On a resume this project is described by what it was, not named.</T>}
            </Card>
            <Card><Label>Technologies</Label><Row>{one.tech.map((t) => <Pill key={t}>{t}</Pill>)}</Row></Card>
            <Card><Label>Skills used</Label><Row>{one.skills.map((s) => <Pill key={s} dot={Brand.orange}>{s}</Pill>)}</Row></Card>
            <Card><Label>Links</Label>{one.links.length ? <Row>{one.links.map((l) => <Pill key={l}>↗ {l}</Pill>)}</Row> : <T size="sm" tone="soft">No links yet.</T>}</Card>
          </>}>
          <Card><Label>Features built</Label>{one.features.map((f) => <Check key={f} done>{f}</Check>)}{one.features.length === 0 && <T size="sm" tone="soft">Nothing listed yet.</T>}</Card>
          <Card>
            <Row style={styles.between}><Label>From your log</Label><T size="xs" tone="soft">{mine.length} {mine.length === 1 ? 'entry' : 'entries'}</T></Row>
            {mine.length === 0 && <T size="sm" tone="soft">No entries yet. Pick this project when you write one.</T>}
            {mine.map((e, i) => (
              <View key={e.id} style={styles.entry}>
                {i > 0 && <Divider />}
                <Row><Pill dot={KIND[e.kind].color}>{KIND[e.kind].label}</Pill><T size="xs" tone="soft">{shortDay(e.daysAgo)}</T>{e.sensitive && <Pill>🔒 Private</Pill>}</Row>
                <T size="sm">{e.text}</T>
              </View>
            ))}
          </Card>
        </Split>
      </Screen>
    );
  }

  const shown = all.filter((p) => filter === 'All' || p.type === filter);
  return (
    <Screen title="Projects" lede="What you built, with what, and the entries that prove it. Company projects and your own." action={<Button onPress={() => setAdding(!adding)}>{adding ? 'Close' : 'Add a project'}</Button>}>
      {adding && (
        <Card>
          <Label>Add a project</Label>
          <Segmented options={PROJECT_TYPES} value={type} onChange={setType} />
          {type === 'Company project' && <Row><T size="sm" tone="soft">Company</T>{WORK.filter((w) => w.role).map((w) => <Pill key={w.name} selected={company === w.name} onPress={() => setCompany(w.name)}>{w.name}</Pill>)}</Row>}
          <View style={styles.form}>
            <Field label="Name" value={form.name} onChangeText={(name) => set({ name })} placeholder="Like: Faster reports" box={styles.half} />
            <Field label="Dates" value={form.dates} onChangeText={(dates) => set({ dates })} placeholder="Like: Jan 2027 to now" box={styles.half} />
            <Field label="What it is" tall value={form.what} onChangeText={(what) => set({ what })} placeholder="One or two plain sentences" box={styles.whole} />
            <Field label="Features you built, one per line" tall value={form.features} onChangeText={(features) => set({ features })} box={styles.half} />
            <Field label="Links, one per line" tall value={form.links} onChangeText={(links) => set({ links })} box={styles.half} />
            <Field label="Technologies, separated by commas" value={form.tech} onChangeText={(tech) => set({ tech })} box={styles.half} />
            <Field label="Skills used, separated by commas" value={form.skills} onChangeText={(skills) => set({ skills })} box={styles.half} />
          </View>
          <Row><Button onPress={save}>Save project</Button><Button quiet onPress={() => { setForm(BLANK); setAdding(false); }}>Cancel</Button><T size="xs" tone="soft">Sample screen: kept until the page is reloaded.</T></Row>
        </Card>
      )}
      <Row style={styles.between}>
        <Segmented options={FILTERS} value={filter} onChange={setFilter} />
        <T size="sm" tone="soft">{shown.length} projects · {shown.reduce((n, p) => n + of(p.name).length, 0)} entries</T>
      </Row>
      <View style={styles.grid}>
        {shown.map((p) => (
          <Pressable key={p.name} onPress={() => open(p.name)} accessibilityRole="button" accessibilityLabel={`Open ${p.name}`} style={styles.tile}>
            <Card style={styles.fill}>
              <Row style={styles.between}><Pill dot={tone(p)}>{p.type}</Pill><T size="xs" tone="soft">{of(p.name).length} {of(p.name).length === 1 ? 'entry' : 'entries'}</T></Row>
              <T size="lg" bold>{p.name}</T>
              <T size="xs" tone="soft">{p.company} · {p.dates}</T>
              <T size="sm" tone="soft" numberOfLines={3}>{p.what}</T>
              <Row>{p.tech.slice(0, 4).map((t) => <Pill key={t}>{t}</Pill>)}</Row>
              <T size="xs" tone="soft">{p.features.length} features · {p.skills.length} skills · open →</T>
            </Card>
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  between: { justifyContent: 'space-between', gap: Spacing.three },
  entry: { gap: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  tile: { flexGrow: 1, flexBasis: 300, maxWidth: 420 },
  fill: { flex: 1 },
  form: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two + 2 },
  half: { flexGrow: 1, flexBasis: 280 },
  whole: { flexBasis: '100%' },
});

// No backend for this page yet: a signed-in person sees "Coming soon", never the sample person.
export default soonInLive(Projects, 'Projects');
