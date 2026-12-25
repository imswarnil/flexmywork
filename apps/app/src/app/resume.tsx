// The resume builder: pick a saved version, tailor it to a job from the log, and change how it
// looks. The page in the middle redraws as you change things. Nothing is saved yet.
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Button, Card, Check, Label, Pill, Progress, Row, Screen, Segmented, Split, T, Toggle, useView } from '@/components/ui';
import { Brand, Fonts, Spacing } from '@/constants/theme';
import { ACCENTS, EDUCATION, KIND, PAIRS, PERSON, RESUME_BODY, SECTIONS, THEMES, VERSIONS, companyOf, shortDay } from '@/data/sample';
import { useStore } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';

const LAYOUTS = ['One column', 'Two columns'] as const;
const TAILOR = ['Job role', 'Job description'] as const;
const VIEWS = ['Resume builder', 'All resumes', 'Tailor for a job'] as const;
const FROM = ['Job role', 'Job description', 'Link to the job'] as const;

export default function Resume() {
  const theme = useTheme();
  const { entries } = useStore();
  const [view, setView] = useView(VIEWS);
  const [from, setFrom] = useState<(typeof FROM)[number]>('Job description');
  const [version, setVersion] = useState(VERSIONS[0].id);
  const [look, setLook] = useState<(typeof THEMES)[number]>('Classic');
  const [layout, setLayout] = useState<(typeof LAYOUTS)[number]>('One column');
  const [accent, setAccent] = useState(ACCENTS[1]);
  const [pair, setPair] = useState<(typeof PAIRS)[number]>('Clean');
  const [hidden, setHidden] = useState<string[]>([]);
  const [sources, setSources] = useState(true);
  const [mode, setMode] = useState<(typeof TAILOR)[number]>('Job description');
  const v = VERSIONS.find((x) => x.id === version)!;
  const show = (s: string) => !hidden.includes(s);
  const day = (id: string) => { const e = entries.find((x) => x.id === id); return e ? shortDay(e.daysAgo) : ''; };

  const head = pair === 'Editorial' ? Fonts?.serif : pair === 'Typewriter' ? Fonts?.mono : Fonts?.sans;
  const body = pair === 'Typewriter' ? Fonts?.sans : Fonts?.sans;
  const scale = look === 'Compact' ? 0.9 : 1;
  const ink = { color: '#14161a', fontFamily: body, fontSize: 14.5 * scale, lineHeight: 21 * scale };
  const Title = ({ children }: { children: string }) => (
    <T size="xs" bold style={[{ color: look === 'Classic' ? '#14161a' : accent, fontFamily: head, letterSpacing: 1.2, textTransform: 'uppercase' }]}>{children}</T>
  );
  const Section = ({ name, children }: { name: string; children: React.ReactNode }) => show(name) ? (
    <View style={[styles.section, look === 'Classic' && styles.ruled, look === 'Compact' && { marginTop: Spacing.two }]}><Title>{name}</Title>{children}</View>
  ) : null;
  const lines = (i: number) => RESUME_BODY.sections[i].lines.map((l) => (
    <View key={l.from} style={styles.bullet}>
      <T style={[ink, { color: accent }]}>•</T>
      <View style={styles.flex}><T style={ink}>{l.text}</T>{sources && <T size="xs" style={styles.source}>from your entry of {day(l.from)}</T>}</View>
    </View>
  ));
  const skills = <Section name="Skills">{layout === 'Two columns' ? RESUME_BODY.skills.map((s) => <T key={s} style={ink}>{s}</T>) : <T style={ink}>{RESUME_BODY.skills.join(' · ')}</T>}</Section>;
  const education = <Section name="Education"><T style={ink}>{EDUCATION}</T></Section>;
  const main = <>
    <Section name="Summary"><T style={ink}>{RESUME_BODY.summary}</T></Section>
    <Section name="What I did">{lines(0)}</Section>
    <Section name="How I work with people">{lines(1)}</Section>
  </>;
  const bold = look === 'Bold';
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
            <TextInput multiline={from === 'Job description'} placeholder={from === 'Job role' ? 'A job title, like "Senior backend engineer"' : from === 'Job description' ? 'Paste the job description here' : 'https://…'} placeholderTextColor={theme.textSecondary} accessibilityLabel={from}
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
    <Screen title="Resumes" lede="Start from the resume you have, tailor it to a job from your log, and make it look the way you want." action={<Row><Button quiet>Save as a new version</Button><Button>Download PDF</Button></Row>}>
      {tabs}
      <Split sideWidth={350}
        side={<>
          <Card>
            <Label>Saved versions</Label>
            {VERSIONS.map((x) => (
              <Pressable key={x.id} onPress={() => setVersion(x.id)} accessibilityRole="button" style={[styles.item, { borderColor: x.id === version ? theme.text : theme.line }]}>
                <View style={styles.flex}><T size="sm" bold>{x.name}</T><T size="xs" tone="soft">{x.forJob} · {shortDay(x.when)} · {x.note}</T></View>
                {x.match > 0 && <Pill dot={x.match >= 75 ? Brand.teal : Brand.sun}>{x.match}%</Pill>}
              </Pressable>
            ))}
            <Row><Button quiet>Compare two</Button><Button quiet>Duplicate</Button></Row>
          </Card>
          <Card>
            <Label>Tailor it from your log</Label>
            <Segmented options={TAILOR} value={mode} onChange={setMode} />
            <TextInput multiline={mode === 'Job description'} placeholder={mode === 'Job role' ? 'A job title, like "Senior backend engineer"' : 'Paste the job description here, or a link to it'} placeholderTextColor={theme.textSecondary} accessibilityLabel={mode}
              style={[styles.input, mode === 'Job description' && styles.tall, { borderColor: theme.line, color: theme.text, backgroundColor: theme.background }]} />
            <Button>Tailor from my log</Button>
            {v.match > 0 && <><Row style={styles.between}><T size="sm" tone="soft">Found in your log</T><T size="sm" bold>{v.match}%</T></Row><Progress value={v.match / 100} color={Brand.orange} /></>}
            <T size="xs" tone="soft">It picks the entries that match and rewrites the lines. What your log does not show is left out, never made up.</T>
          </Card>
          <Card>
            <Label>Design</Label>
            <T size="sm" tone="soft">Theme</T>
            <Row>{THEMES.map((t) => <Pill key={t} selected={look === t} onPress={() => setLook(t)}>{t}</Pill>)}</Row>
            <T size="sm" tone="soft">Layout</T>
            <Segmented options={LAYOUTS} value={layout} onChange={setLayout} />
            <T size="sm" tone="soft">Colour</T>
            <Row>{ACCENTS.map((c) => <Pressable key={c} onPress={() => setAccent(c)} accessibilityRole="button" accessibilityLabel={`Colour ${c}`} style={[styles.swatch, { backgroundColor: c, borderColor: c === accent ? theme.text : 'transparent' }]} />)}</Row>
            <T size="sm" tone="soft">Fonts</T>
            <Row>{PAIRS.map((p) => <Pill key={p} selected={pair === p} onPress={() => setPair(p)}>{p}</Pill>)}</Row>
          </Card>
          <Card>
            <Label>Show or hide</Label>
            {SECTIONS.map((s) => <Toggle key={s} on={show(s)} onChange={(on) => setHidden(on ? hidden.filter((h) => h !== s) : [...hidden, s])}>{s}</Toggle>)}
            <Toggle on={sources} onChange={setSources}>Where each line came from (not printed)</Toggle>
          </Card>
        </>}>
        <Row style={styles.between}>
          <View><T bold>{v.name}</T><T size="sm" tone="soft">{v.forJob} · {look}, {layout.toLowerCase()}, {pair.toLowerCase()} fonts</T></View>
          <Row><Button quiet>Edit text</Button><Button quiet>Undo</Button></Row>
        </Row>
        <View style={[styles.canvas, { backgroundColor: theme.backgroundSelected, borderColor: theme.line }]}>
          <View style={styles.paper}>
            <View style={[styles.header, bold && { backgroundColor: accent, padding: Spacing.four, margin: -Spacing.five, marginBottom: Spacing.two }, look === 'Modern' && { borderLeftWidth: 5, borderLeftColor: accent, paddingLeft: Spacing.three }, look === 'Classic' && styles.center]}>
              <T style={{ fontFamily: head, fontSize: 28 * scale, lineHeight: 34 * scale, fontWeight: 700, letterSpacing: -0.5, color: bold ? '#fff' : '#14161a' }}>{PERSON.name}</T>
              <T size="sm" style={{ color: bold ? 'rgba(255,255,255,0.85)' : '#5d616b', fontFamily: body }}>{PERSON.role} · city, country · email · link</T>
            </View>
            {layout === 'One column' ? <>{main}{skills}{education}</> : (
              <View style={styles.cols}>
                <View style={styles.narrow}>{skills}{education}</View>
                <View style={styles.flex}>{main}</View>
              </View>
            )}
          </View>
        </View>
      </Split>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  between: { justifyContent: 'space-between' },
  item: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderWidth: 1, borderRadius: 12, padding: Spacing.two + 2 },
  input: { borderWidth: 1, borderRadius: 12, padding: Spacing.two + 2, fontSize: 14, ...({ outlineStyle: 'none' } as object) },
  tall: { minHeight: 84, textAlignVertical: 'top' },
  swatch: { width: 26, height: 26, borderRadius: 13, borderWidth: 2 },
  canvas: { borderWidth: 1, borderRadius: 18, padding: Spacing.four, alignItems: 'center' },
  paper: { width: '100%', maxWidth: 720, backgroundColor: '#fffdf8', borderRadius: 4, padding: Spacing.five, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 20, shadowOffset: { width: 0, height: 8 } },
  header: { gap: 4 },
  center: { alignItems: 'center' },
  section: { marginTop: Spacing.three, gap: Spacing.two },
  ruled: { borderTopWidth: 1, borderTopColor: '#dedad0', paddingTop: Spacing.three },
  bullet: { flexDirection: 'row', gap: Spacing.two },
  source: { color: '#b5461c', marginTop: 2 },
  cols: { flexDirection: 'row', gap: Spacing.four },
  narrow: { width: 170 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  tile: { flexGrow: 1, flexBasis: 260, maxWidth: 380 },
  thumb: { backgroundColor: '#fffdf8', borderWidth: 1, borderColor: '#dedad0', borderRadius: 8, padding: Spacing.three, gap: 7, height: 150 },
  bar: { height: 6, borderRadius: 3, backgroundColor: '#dedad0' },
  new: { borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 18, alignItems: 'center', justifyContent: 'center', padding: Spacing.four, gap: 4, minHeight: 240 },
  centerText: { textAlign: 'center' },
});
