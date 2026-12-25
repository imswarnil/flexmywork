// Resumes: the builder (components/resume-builder), where you write on the page itself; every saved
// version; and tailoring one to a job from the log. Nothing is saved yet.
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ResumeBuilder, useBuilder } from '@/components/resume-builder';
import { Button, Card, Check, Label, Pill, Row, Screen, Segmented, Split, T, useView , soonInLive } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { KIND, VERSIONS, companyOf, shortDay } from '@/data/sample';
import { useStore } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';

const VIEWS = ['Resume builder', 'All resumes', 'Tailor for a job'] as const;
const FROM = ['Job role', 'Job description', 'Link to the job'] as const;

function Resume() {
  const theme = useTheme();
  const { entries } = useStore();
  const [view, setView] = useView(VIEWS);
  const [from, setFrom] = useState<(typeof FROM)[number]>('Job description');
  const [version, setVersion] = useState(VERSIONS[0].id);
  const b = useBuilder();
  const tabs = <Segmented options={VIEWS} value={view} onChange={setView} />;

  if (view === 'All resumes') return (
    <Screen title="Resumes" lede="Every version you have saved. Each one remembers the job it was made for and the entries behind it." action={<Button onPress={() => setView('Tailor for a job')}>Tailor a resume for a job →</Button>}>
      {tabs}
      <View style={styles.grid}>
        {VERSIONS.map((x) => (
          <Card key={x.id} style={styles.tile}>
            <View style={styles.thumb}>
              <View style={[styles.bar, { width: '55%', height: 9, backgroundColor: '#14161a' }]} />
              {[90, 76, 84, 60, 88, 70].map((w, i) => <View key={i} style={[styles.bar, { width: `${w}%` }]} />)}
            </View>
            <Row style={styles.between}><T bold>{x.name}</T>{x.match > 0 && <Pill dot={x.match >= 75 ? Brand.teal : Brand.sun}>{x.match}% match</Pill>}</Row>
            <T size="xs" tone="soft">{x.forJob} · {shortDay(x.when)} · {x.note}</T>
            <Row><Button quiet onPress={() => { setVersion(x.id); setView('Resume builder'); }}>Open</Button><Button quiet>Duplicate</Button><Button quiet>PDF</Button></Row>
          </Card>
        ))}
        <Pressable onPress={() => setView('Tailor for a job')} accessibilityRole="button" style={[styles.tile, styles.new, { borderColor: theme.textSecondary }]}>
          <T size="xl" bold>+</T><T bold>Tailor a resume for a job</T><T size="sm" tone="soft" style={styles.centerText}>Paste a role, a description or a link. It is written from your log.</T>
        </Pressable>
      </View>
    </Screen>
  );

  if (view === 'Tailor for a job') {
    const picked = entries.filter((e) => !e.sensitive && e.kind !== 'learned').slice(0, 6);
    const skipped = entries.filter((e) => e.sensitive).length;
    return (
      <Screen title="Tailor for a job" lede="Three steps: the job, the entries that fit it, the resume. Nothing is added that your log does not show.">
        {tabs}
        <Split
          side={<>
            <Card><Label>Starts from</Label><T bold>General resume</T><T size="sm" tone="soft">Your own text, for the years before the log. Change it under You, Your resume.</T></Card>
            <Card><Label>Left out</Label><Check done>{`${skipped} private ${skipped === 1 ? 'entry' : 'entries'} skipped`}</Check><Check done>Confidential companies written as a description</Check><Check done>Skills the job asks for that your log does not show</Check></Card>
          </>}>
          <Card>
            <Label>1 · The job</Label>
            <Segmented options={FROM} value={from} onChange={setFrom} />
            <TextInput multiline={from === 'Job description'} placeholder={from === 'Job role' ? 'A job title, like "Staff engineer, platform"' : from === 'Job description' ? 'Paste the job description here' : 'https://…'} placeholderTextColor={theme.textSecondary} accessibilityLabel={from}
              style={[styles.input, from === 'Job description' && styles.tall, { borderColor: theme.line, color: theme.text, backgroundColor: theme.background }]} />
          </Card>
          <Card>
            <Row style={styles.between}><Label>2 · Entries that fit</Label><T size="xs" tone="soft">{picked.length} picked · untick any you do not want used</T></Row>
            {picked.map((e) => <Check key={e.id} done>{`${e.text}  ·  ${KIND[e.kind].label}, ${companyOf(e.project)}, ${shortDay(e.daysAgo)}`}</Check>)}
          </Card>
          <Card>
            <Label>3 · The resume</Label>
            <T size="sm" tone="soft">Each line will show the entry it came from. You choose the look afterwards.</T>
            <Row><Button onPress={() => setView('Resume builder')}>Write the resume</Button><Button quiet>Save the job to the board</Button></Row>
          </Card>
        </Split>
      </Screen>
    );
  }

  return (
    <ResumeBuilder b={b} version={version} setVersion={setVersion} onTailor={() => setView('Tailor for a job')}
      top={<View style={styles.head}><View style={styles.flex}><T size="xl" bold>Resume builder</T><T size="sm" tone="soft">Write on the page. Change the look from the bar above it.</T></View>{tabs}</View>} />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2, minWidth: 200 },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.two + 4, paddingHorizontal: Spacing.four },
  between: { justifyContent: 'space-between' },
  input: { borderWidth: 1, borderRadius: 12, padding: Spacing.two + 2, fontSize: 14, ...({ outlineStyle: 'none' } as object) },
  tall: { minHeight: 84, textAlignVertical: 'top' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  tile: { flexGrow: 1, flexBasis: 260, maxWidth: 380 },
  thumb: { backgroundColor: '#fffdf8', borderWidth: 1, borderColor: '#dedad0', borderRadius: 8, padding: Spacing.three, gap: 7, height: 150 },
  bar: { height: 6, borderRadius: 3, backgroundColor: '#dedad0' },
  new: { borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 18, alignItems: 'center', justifyContent: 'center', padding: Spacing.four, gap: 4, minHeight: 240 },
  centerText: { textAlign: 'center' },
});

// No backend for this page yet: a signed-in person sees "Coming soon", never the sample person.
export default soonInLive(Resume, 'Resumes');
