import { Link } from 'expo-router';
import { View } from 'react-native';

import { Composer, EntryRow, Heat } from '@/components/log';
import { Button, Card, Check, Label, Progress, Row, Screen, Split, Stat, T } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { JOBS, PERSON, SKILLS } from '@/data/sample';
import { useStore } from '@/data/store';
import { config } from '@/lib/config';

/** Days in a row with an entry, counted back from today (or from yesterday, if today is still empty). */
function streak(days: Set<number>) {
  let n = 0;
  for (let d = days.has(0) ? 0 : 1; days.has(d); d++) n++;
  return n;
}

// A signed-in person's home: their own log and nothing of the sample person.
function LiveHome() {
  const { entries, profile, loading, more } = useStore();
  const first = profile.name.split(' ')[0];
  return (
    <Screen title={first ? `Good to see you, ${first}.` : 'Good to see you.'} lede="A minute now saves an hour when you need a resume.">
      <Split
        side={<Card><Label>What comes next</Label><T size="lg" bold>Coming soon.</T><T size="sm" tone="soft">Your log is saved. Resumes, jobs, documents and the learning plan are built from it, and they are next.</T></Card>}>
        <Composer />
        <Row gap={Spacing.three}>
          <Stat label="This week" value={`${entries.filter((e) => e.daysAgo < 7).length} entries`} />
          <Stat label="Days in a row" value={`${streak(new Set(entries.map((e) => e.daysAgo)))}`} />
          <Stat label="In your log" value={`${entries.length}${more ? '+' : ''}`} />
        </Row>
        <Card>
          <Row style={{ justifyContent: 'space-between' }}><T bold>Last 12 weeks</T><T size="xs" tone="soft">each square is a day</T></Row>
          <Heat />
        </Card>
        <Card>
          <Row style={{ justifyContent: 'space-between' }}><T bold>Latest entries</T><Link href="/log"><T size="sm" style={{ color: Brand.orange }} bold>Open the log →</T></Link></Row>
          {entries.length === 0 && <T tone="soft">{loading ? 'Loading your log.' : 'Nothing yet. Write your first entry above.'}</T>}
          <View>{entries.slice(0, 4).map((e) => <EntryRow key={e.id} entry={e} compact />)}</View>
        </Card>
      </Split>
    </Screen>
  );
}

function SampleHome() {
  const { entries } = useStore();
  const week = entries.filter((e) => e.daysAgo < 7).length;
  const interview = JOBS.Interview[0];
  return (
    <Screen title={`Good to see you, ${PERSON.name.split(' ')[0]}.`} lede="A minute now saves an hour when you need a resume.">
      <Split
        side={<>
          <Card>
            <Label>Up next</Label>
            <T size="lg" bold>{interview.title}</T>
            <T size="sm" tone="soft">{interview.company} · {interview.note}</T>
            <Row><Link href="/jobs" asChild><Button>Prepare</Button></Link><Link href="/resume" asChild><Button quiet>Open resume</Button></Link></Row>
          </Card>
          <Card>
            <Label>Your goal</Label>
            <T bold>{PERSON.goal}</T>
            {SKILLS.slice(0, 2).map((s) => (
              <View key={s.name} style={{ gap: 5 }}>
                <Row style={{ justifyContent: 'space-between' }}><T size="sm">{s.name}</T><T size="xs" tone="soft">{s.done} of {s.of}</T></Row>
                <Progress value={s.done / s.of} />
              </View>
            ))}
            <Link href="/learn" asChild><Button quiet>See the plan</Button></Link>
          </Card>
          <Card>
            <Label>Getting started</Label>
            <Check done>Write your first entry</Check>
            <Check done>Write on three days in a row</Check>
            <Check done={false}>Match your log to a job</Check>
            <Check done={false}>Add your documents</Check>
          </Card>
        </>}>
        <Composer />
        <Row gap={Spacing.three}>
          <Stat label="This week" value={`${week} entries`} />
          <Stat label="Days in a row" value="4" note="best: 9" />
          <Stat label="In your log" value={`${entries.length + 15}`} note="since October" />
        </Row>
        <Card>
          <Row style={{ justifyContent: 'space-between' }}><T bold>Last 12 weeks</T><T size="xs" tone="soft">each square is a day</T></Row>
          <Heat />
        </Card>
        <Card>
          <Row style={{ justifyContent: 'space-between' }}><T bold>Latest entries</T><Link href="/log"><T size="sm" style={{ color: Brand.orange }} bold>Open the log →</T></Link></Row>
          <View>{entries.slice(0, 4).map((e) => <EntryRow key={e.id} entry={e} compact />)}</View>
        </Card>
      </Split>
    </Screen>
  );
}

export default config.mode === 'live' ? LiveHome : SampleHome;
