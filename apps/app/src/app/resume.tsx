// The resume builder: pick a saved version, tailor it to a job from the log, and change how it
// looks. The page in the middle redraws as you change things. Nothing is saved yet.
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Button, Card, Label, Pill, Progress, Row, Screen, Segmented, Split, T, Toggle } from '@/components/ui';
import { Brand, Fonts, Spacing } from '@/constants/theme';
import { ACCENTS, EDUCATION, PAIRS, PERSON, RESUME_BODY, SECTIONS, THEMES, VERSIONS, shortDay } from '@/data/sample';
import { useStore } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';

const LAYOUTS = ['One column', 'Two columns'] as const;
const TAILOR = ['Job role', 'Job description'] as const;

export default function Resume() {
  const theme = useTheme();
  const { entries } = useStore();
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

  return (
    <Screen title="Resumes" lede="Start from the resume you have, tailor it to a job from your log, and make it look the way you want." action={<Row><Button quiet>Save as a new version</Button><Button>Download PDF</Button></Row>}>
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
});
