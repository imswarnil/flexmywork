// The public profile: the page at flexmywork.com/<handle>, what it shows, and the recruiter chat on
// it. Private entries and confidential companies never appear. Sample data; nothing is published.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Card, Check, Divider, Field, Label, Pill, Progress, Row, Screen, Split, T, Toggle } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { DRAFT, GOALS, HANDLE, KIND, PERSON, PROFILE, PROJECT_INFO, PUBLIC_PARTS, RECRUITER_CHAT, RECRUITER_LIMIT, TAKEN, WORK, shortDay } from '@/data/sample';
import { useStore } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';

const secret = (company: string) => !!WORK.find((w) => w.name === company)?.confidential;

export default function Profile() {
  const theme = useTheme();
  const { entries } = useStore();
  const [handle, setHandle] = useState(HANDLE);
  const [live, setLive] = useState(false);
  const [parts, setParts] = useState<Record<string, boolean>>(Object.fromEntries(PUBLIC_PARTS));
  const [asked, setAsked] = useState(2);
  const [draft, setDraft] = useState('');

  const okShape = /^[a-z0-9][a-z0-9-]{2,19}$/.test(handle);
  const taken = TAKEN.includes(handle);
  const open = entries.filter((e) => !e.sensitive && !secret(WORK.find((w) => w.projects.includes(e.project ?? ''))?.name ?? ''));
  const kept = entries.length - open.length;
  const highlights = open.filter((e) => e.kind === 'shipped').slice(0, 4);
  const projects = PROJECT_INFO.filter((p) => !secret(p.company) && p.type === 'Company project').slice(0, 3);
  const left = RECRUITER_LIMIT - asked;
  const next = RECRUITER_CHAT[asked];
  const ask = () => { if (left > 0) { setAsked(asked + 1); setDraft(''); } };

  return (
    <Screen title="Public profile" lede="A page of your work that you choose to share. A recruiter can read it and ask a few questions, answered only from what is public."
      action={<Row><Pill dot={live ? Brand.teal : Brand.sun}>{live ? 'Published' : 'Not published'}</Pill><Button onPress={() => setLive(!live)}>{live ? 'Take it down' : 'Publish page'}</Button></Row>}>
      <Split sideWidth={360}
        side={<>
          <Card>
            <Label>Your handle</Label>
            <Row style={styles.nowrap}><T size="sm" tone="soft">flexmywork.com/</T><Field accessibilityLabel="Handle" value={handle} onChangeText={(t) => setHandle(t.toLowerCase().replace(/[^a-z0-9-]/g, ''))} autoCapitalize="none" box={styles.flex} /></Row>
            <Row>
              {!okShape ? <Pill dot={Brand.sun}>3 to 20 letters, numbers or dashes</Pill> : taken ? <Pill dot={Brand.orange}>Taken</Pill> : <Pill dot={Brand.teal}>Available</Pill>}
              {okShape && taken && <Pill onPress={() => setHandle(`${handle}-dev`.slice(0, 20))}>Try {`${handle}-dev`.slice(0, 20)}</Pill>}
            </Row>
            <T size="xs" tone="soft">Sample check. Each handle belongs to one person and can be changed later.</T>
          </Card>
          <Card>
            <Label>What is shown</Label>
            {PUBLIC_PARTS.map(([name]) => <Toggle key={name} on={parts[name]} onChange={(on) => setParts({ ...parts, [name]: on })}>{name}</Toggle>)}
          </Card>
          <Card>
            <Label>Never shown</Label>
            <Check done>Entries you marked private</Check>
            <Check done>Entries from a confidential company. The company is written as a description, never by name</Check>
            <Check done>Your documents, email and phone</Check>
            <Check done>Anything you have not turned on above</Check>
            <T size="xs" tone="soft">{kept} of your {entries.length} entries are kept back right now.</T>
          </Card>
        </>}>
        <Card pad={false} style={styles.clip}>
          <Row style={[styles.address, { borderColor: theme.line, backgroundColor: theme.backgroundSelected }]}>
            <View style={styles.lights}>{[Brand.orange, Brand.sun, Brand.teal].map((c) => <View key={c} style={[styles.light, { backgroundColor: c }]} />)}</View>
            <View style={[styles.url, { backgroundColor: theme.backgroundElement }]}><T size="xs" tone="soft">flexmywork.com/{handle || 'your-handle'}</T></View>
            <Label>Preview</Label>
          </Row>
          <View style={styles.page}>
            <Row gap={Spacing.three}>
              <View style={styles.avatar}><T size="xl" bold style={styles.white}>{PERSON.initials}</T></View>
              <View style={styles.flex}>
                <T size="xl" bold>{PERSON.name}</T>
                {parts['Headline and summary'] && <T size="sm" tone="soft">{PROFILE.headline}</T>}
              </View>
              {parts['Resume to download'] && <Button quiet>Resume, PDF</Button>}
            </Row>
            {parts['Headline and summary'] && <T size="sm">{DRAFT.summary}</T>}
            {parts['Work history'] && <>
              <Divider /><Label>Work</Label>
              {WORK.filter((w) => w.role).map((w) => <Row key={w.name} style={styles.between}><T size="sm"><T size="sm" bold>{w.role}</T>, {w.confidential ? w.alias : w.name}</T><T size="xs" tone="soft">{w.years}</T></Row>)}
            </>}
            {parts.Projects && <>
              <Divider /><Label>Projects</Label>
              <View style={styles.grid}>{projects.map((p) => <View key={p.name} style={[styles.tile, { borderColor: theme.line }]}><T size="sm" bold>{p.name}</T><T size="xs" tone="soft" numberOfLines={3}>{p.what}</T><Row>{p.tech.slice(0, 3).map((t) => <Pill key={t}>{t}</Pill>)}</Row></View>)}</View>
            </>}
            {parts.Skills && <><Divider /><Label>Skills, each shown in the log</Label><Row>{PROFILE.skills.slice(0, 5).map((s) => <Pill key={s} dot={Brand.orange}>{s}</Pill>)}</Row></>}
            {parts['Highlights from your log'] && <>
              <Divider /><Label>From the work log</Label>
              {highlights.map((e) => <Row key={e.id} style={styles.nowrap}><Pill dot={KIND[e.kind].color}>{shortDay(e.daysAgo)}</Pill><T size="sm" style={styles.flex}>{e.text}</T></Row>)}
            </>}
            {parts.Goals && <><Divider /><Label>Working towards</Label><Row>{GOALS.map((g) => <Pill key={g.id}>{g.title}</Pill>)}</Row></>}
            {parts['Recruiter chat'] && <><Divider /><Row style={styles.between}><T size="sm" tone="soft">Hiring? Ask up to {RECRUITER_LIMIT} questions about this person's work.</T><Button>Ask about this person</Button></Row></>}
          </View>
        </Card>

        {parts['Recruiter chat'] && (
          <Card>
            <Row style={styles.between}>
              <View style={styles.flex}><Label>Recruiter chat, as a recruiter sees it</Label><T size="sm" tone="soft">Answers come only from your public log and resume. Each one names the entries it used. If the log does not show it, the answer says so.</T></View>
              <View style={styles.count}><T size="lg" bold>{asked} of {RECRUITER_LIMIT}</T><T size="xs" tone="soft">questions used</T></View>
            </Row>
            <Progress value={asked / RECRUITER_LIMIT} color={left === 0 ? Brand.orange : Brand.teal} />
            {RECRUITER_CHAT.slice(0, asked).map((turn, i) => (
              <View key={turn.q} style={styles.turn}>
                <View style={[styles.q, { backgroundColor: theme.text }]}><T size="xs" style={{ color: theme.background, opacity: 0.7 }}>Question {i + 1}</T><T size="sm" style={{ color: theme.background }}>{turn.q}</T></View>
                <View style={[styles.a, { borderColor: theme.line, backgroundColor: theme.background }]}>
                  <T size="sm">{turn.a}</T>
                  <Row>{turn.from.map((id) => { const e = entries.find((x) => x.id === id); return e ? <Pill key={id} dot={KIND[e.kind].color}>✎ entry of {shortDay(e.daysAgo)}</Pill> : null; })}</Row>
                </View>
              </View>
            ))}
            {left > 0 ? (
              <Row style={styles.nowrap}>
                <Field accessibilityLabel="Recruiter question" value={draft} onChangeText={setDraft} placeholder={next.q} box={styles.flex} />
                <Button onPress={ask}>Ask</Button>
              </Row>
            ) : <T size="sm" tone="soft">That was the last question. To learn more, the recruiter can write to you through the page.</T>}
            <Row style={styles.between}><T size="xs" tone="soft">{left > 0 ? `${left} ${left === 1 ? 'question' : 'questions'} left for this recruiter. Sample answers.` : 'Limit reached for this recruiter.'}</T>{asked > 2 && <Pill onPress={() => setAsked(2)}>Reset the sample</Pill>}</Row>
          </Card>
        )}
      </Split>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  between: { justifyContent: 'space-between', gap: Spacing.three },
  nowrap: { flexWrap: 'nowrap', alignItems: 'flex-start' },
  white: { color: '#fff' },
  clip: { overflow: 'hidden' },
  address: { flexWrap: 'nowrap', gap: Spacing.three, paddingVertical: Spacing.two, paddingHorizontal: Spacing.three, borderBottomWidth: 1 },
  lights: { flexDirection: 'row', gap: 5 },
  light: { width: 9, height: 9, borderRadius: 5 },
  url: { flex: 1, borderRadius: 999, paddingVertical: 5, paddingHorizontal: Spacing.three },
  page: { padding: Spacing.four, gap: Spacing.three },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: Brand.teal, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two + 2 },
  tile: { flexGrow: 1, flexBasis: 190, borderWidth: 1, borderRadius: 12, padding: Spacing.two + 4, gap: 6 },
  count: { alignItems: 'flex-end' },
  turn: { gap: 6 },
  q: { alignSelf: 'flex-end', maxWidth: '85%', borderRadius: 14, borderBottomRightRadius: 4, paddingVertical: Spacing.two, paddingHorizontal: Spacing.three, gap: 2 },
  a: { alignSelf: 'flex-start', maxWidth: '92%', borderWidth: 1, borderRadius: 14, borderBottomLeftRadius: 4, padding: Spacing.three, gap: Spacing.two },
});
