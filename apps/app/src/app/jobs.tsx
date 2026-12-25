import { useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { Button, Card, Check, Label, Pill, Progress, Row, Screen, Segmented, Stat, T, useView , soonInLive } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { COMPANIES, FOUND, JOBS, OPENINGS, PREP, PROFILE, matchJob } from '@/data/sample';
import { useStore } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';

const TABS = ['Board', 'For you', 'Find by link', 'Target companies'] as const;

function Jobs() {
  const theme = useTheme();
  const [tab, setTab] = useView(TABS);
  const [link, setLink] = useState('');
  const [read, setRead] = useState(false);
  const { entries } = useStore();
  const [saved, setSaved] = useState<string[]>([]);
  const all = Object.values(JOBS).flat();
  const matched = OPENINGS.map((job) => ({ ...job, ...matchJob(job.asks, entries) })).sort((a, b) => b.percent - a.percent);
  return (
    <Screen title="Jobs" lede="Every job you are going for, the companies you are aiming at, and the resume made for each." action={<Segmented options={TABS} value={tab} onChange={setTab} />}>
      {tab === 'Board' && <>
        <Row gap={Spacing.three}>
          <Stat label="In play" value={`${all.length}`} />
          <Stat label="Interviews" value={`${JOBS.Interview.length}`} note="next: Thursday" />
          <Stat label="Best match" value={`${Math.max(...all.map((j) => j.match))}%`} />
        </Row>
        <ScrollView horizontal contentContainerStyle={styles.board}>
          {Object.entries(JOBS).map(([stage, jobs]) => (
            <View key={stage} style={[styles.lane, { borderColor: theme.line }]}>
              <Row style={styles.between}><Label>{stage}</Label><T size="xs" tone="soft">{jobs.length}</T></Row>
              {jobs.length === 0 && <T size="sm" tone="soft">Nothing here yet.</T>}
              {jobs.map((j) => (
                <Card key={j.title}>
                  <T bold>{j.title}</T>
                  <T size="sm" tone="soft">{j.company}</T>
                  <Row><Pill dot={j.match >= 75 ? Brand.teal : Brand.sun}>{j.match}% match</Pill></Row>
                  <T size="xs" tone="soft">{j.note}</T>
                </Card>
              ))}
            </View>
          ))}
        </ScrollView>
        <Card>
          <Label>Prepare for Thursday</Label>
          <T bold>{JOBS.Interview[0].title} · {JOBS.Interview[0].company}</T>
          <T size="sm" tone="soft">Likely questions, each with entries from your log that answer it.</T>
          {PREP.map((q, i) => <Check key={q} done={i === 0}>{q}</Check>)}
          <Row><Button>Practise answers</Button><Button quiet>Download documents</Button></Row>
        </Card>
      </>}

      {tab === 'For you' && <>
        <Row style={styles.between}>
          <T tone="soft" style={styles.flex}>Open jobs compared with your log. A skill counts in full when two or more entries show it, and half when one does. Private entries are not counted.</T>
          <Row>{PROFILE.skills.slice(0, 4).map((s) => <Pill key={s} dot={Brand.orange}>{s}</Pill>)}</Row>
        </Row>
        {matched.map((job) => {
          const found = job.rows.filter((r) => r.n > 0);
          const missing = job.rows.filter((r) => r.n === 0);
          const on = saved.includes(job.title);
          return (
            <Card key={job.title}>
              <Row style={styles.between}>
                <View style={styles.flex}><T size="lg" bold>{job.title}</T><T size="sm" tone="soft">{job.company} · {job.place} · posted {job.posted} {job.posted === 1 ? 'day' : 'days'} ago</T></View>
                <View style={styles.right}><T size="xl" bold>{job.percent}%</T><T size="xs" tone="soft">found in your log</T></View>
              </Row>
              <Progress value={job.percent / 100} color={job.percent >= 75 ? Brand.teal : job.percent >= 50 ? Brand.sun : Brand.orange} />
              <View style={styles.cols}>
                <View style={styles.col}>
                  <Label>Why it matches</Label>
                  {found.length === 0 && <T size="sm" tone="soft">Nothing in your log yet.</T>}
                  {found.map((r) => <Check key={r.skill} done>{`${r.skill}  ·  ${r.n} ${r.n === 1 ? 'entry, thin' : 'entries'}`}</Check>)}
                </View>
                <View style={styles.col}>
                  <Label>What is missing</Label>
                  {missing.length === 0 && <T size="sm" tone="soft">Nothing. Your log shows every skill asked for.</T>}
                  {missing.map((r) => <Check key={r.skill} done={false}>{`${r.skill}  ·  ${PROFILE.skills.includes(r.skill) ? 'on your profile, but no entry shows it' : 'not in your log yet'}`}</Check>)}
                </View>
              </View>
              <Row><Button>Tailor a resume for it</Button><Button quiet onPress={() => setSaved(on ? saved.filter((t) => t !== job.title) : [...saved, job.title])}>{on ? 'Saved to the board ✓' : 'Save to the board'}</Button>{missing.length > 0 && <Button quiet>Add the gaps to Learn</Button>}</Row>
            </Card>
          );
        })}
        <T size="xs" tone="soft">Sample jobs. Real ones are fetched for your profile once the server is there.</T>
      </>}

      {tab === 'Find by link' && <>
        <Card>
          <Label>Paste a link to a job</Label>
          <T size="sm" tone="soft">From a company's careers page or a job board. We read the page and compare it with your log.</T>
          <Row style={styles.nowrap}>
            <TextInput value={link} onChangeText={setLink} placeholder="https://…" placeholderTextColor={theme.textSecondary} accessibilityLabel="Job link" autoCapitalize="none"
              style={[styles.input, { borderColor: theme.line, color: theme.text, backgroundColor: theme.background }]} />
            <Button onPress={() => { if (!link) setLink(FOUND.url); setRead(true); }}>Read this job</Button>
          </Row>
          <T size="xs" tone="soft">No link? Paste the job description as text in Resumes, under "Tailor it from your log".</T>
        </Card>
        {read && (
          <Card>
            <Row style={styles.between}>
              <View style={styles.flex}><T size="lg" bold>{FOUND.title}</T><T size="sm" tone="soft">{FOUND.company} · {FOUND.place}</T></View>
              <View style={styles.right}><T size="xl" bold>{FOUND.match}%</T><T size="xs" tone="soft">found in your log</T></View>
            </Row>
            <Progress value={FOUND.match / 100} color={Brand.orange} />
            <Label>What it asks for</Label>
            {FOUND.asks.map(([what, has]) => <Check key={what} done={has}>{what}{has ? '' : '  ·  not in your log yet'}</Check>)}
            <Row><Button>Tailor a resume for it</Button><Button quiet>Save to the board</Button><Button quiet>Add the gaps to Learn</Button></Row>
            <T size="xs" tone="soft">Sample result. Reading real pages comes with the server.</T>
          </Card>
        )}
      </>}

      {tab === 'Target companies' && <>
        <Row style={styles.between}><T tone="soft">The companies you most want. We watch their open roles and tell you how ready your log makes you.</T><Button>Add a company</Button></Row>
        <View style={styles.grid}>
          {COMPANIES.map((c, i) => (
            <Card key={c.name} style={styles.company}>
              <Row style={styles.between}><T size="lg" bold>{c.name}</T>{i === 2 && <Pill dot={Brand.orange}>Top choice</Pill>}</Row>
              <T size="sm" tone="soft">{c.why}</T>
              <Row style={styles.between}><T size="sm">Ready</T><T size="sm" bold>{c.ready}%</T></Row>
              <Progress value={c.ready / 100} color={c.ready >= 75 ? Brand.teal : Brand.sun} />
              <Label>Still to show</Label>
              <Row>{c.gap.map((g) => <Pill key={g}>{g}</Pill>)}</Row>
              <T size="xs" tone="soft">{c.open} open {c.open === 1 ? 'role' : 'roles'} that fit · {c.next}</T>
              <Row><Button quiet>See roles</Button><Button quiet>Plan for this company</Button></Row>
            </Card>
          ))}
        </View>
      </>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  between: { justifyContent: 'space-between', gap: Spacing.three },
  flex: { flex: 1 },
  right: { alignItems: 'flex-end' },
  nowrap: { flexWrap: 'nowrap' },
  input: { flex: 1, borderWidth: 1, borderRadius: 999, paddingVertical: Spacing.two, paddingHorizontal: Spacing.three, fontSize: 14, ...({ outlineStyle: 'none' } as object) },
  board: { gap: Spacing.three, paddingBottom: Spacing.one },
  lane: { width: 272, gap: Spacing.two + 2, borderWidth: 1, borderStyle: 'dashed', borderRadius: 18, padding: Spacing.two + 4, alignSelf: 'flex-start', minHeight: 140 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  cols: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  col: { flexGrow: 1, flexBasis: 260, gap: Spacing.two },
  company: { flexGrow: 1, flexBasis: 300, maxWidth: 420 },
});

// No backend for this page yet: a signed-in person sees "Coming soon", never the sample person.
export default soonInLive(Jobs, 'Jobs');
