import { Link } from 'expo-router';
import { View } from 'react-native';

import { CompletionCard } from '@/components/completion';
import { Composer, EntryRow, Heat } from '@/components/log';
import { Button, Card, Label, More, Notice, Progress, Row, Screen, Split, Stat, T, liveOr } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { JOBS, PERSON, SKILLS } from '@/data/sample';
import { dated } from '@/data/span';
import { useStore } from '@/data/store';

/** Days in a row with an entry, counted back from today (or from yesterday, if today is still empty). */
function streak(days: Set<number>) {
  let n = 0;
  for (let d = days.has(0) ? 0 : 1; days.has(d); d++) n++;
  return n;
}

// A signed-in person's home: their own log and nothing of the sample person.
function LiveHome() {
  const { entries, profile, loading, more, failed, error, reload } = useStore();
  const first = profile.name.split(' ')[0];
  return (
    <Screen title={first ? `Good to see you, ${first}.` : 'Good to see you.'} lede="A minute now saves an hour when you need a resume.">
      <Split
        side={<>
          <CompletionCard compact />
          <Card>
            <Label>Next job</Label>
            <T size="sm" tone="soft">Save a job from its link and keep track of where it stands.</T>
            <Row><Link href={{ pathname: '/jobs', params: { view: 'find-by-link' } }} asChild><Button quiet icon="link">Add a job by link</Button></Link><Link href="/prepare" asChild><Button quiet icon="mic">Prepare</Button></Link></Row>
          </Card>
          <Card>
            <Label>Your plan</Label>
            <T size="sm" tone="soft">What to do next, worked out from your log, your saved jobs and your dream roles.</T>
            <Row><Link href="/roadmap" asChild><Button quiet icon="map">Open your plan</Button></Link><Link href="/dream" asChild><Button quiet icon="star">Dream roles</Button></Link></Row>
          </Card>
        </>}>
        {failed && <Notice error={error} onRetry={reload} />}
        <Composer />
        <Row gap={Spacing.three}>
          <Stat label="This week" value={count(dated(entries).filter((e) => e.daysAgo < 7).length)} />
          <Stat label="Days in a row" value={`${streak(new Set(dated(entries).map((e) => e.daysAgo)))}`} />
          <Stat label="In your log" value={`${entries.length}${more ? '+' : ''}`} />
        </Row>
        <Card>
          <Row style={{ justifyContent: 'space-between' }}><T bold>Last 12 weeks</T><T size="xs" tone="soft">each square is a day</T></Row>
          <Heat />
        </Card>
        <Card>
          <Row style={{ justifyContent: 'space-between' }}><T bold>Latest entries</T><Link href="/log"><More>Open the log</More></Link></Row>
          {entries.length === 0 && <T tone="soft">{loading ? 'Loading your log.' : 'Nothing yet. Write your first entry above.'}</T>}
          <View>{entries.slice(0, 4).map((e) => <EntryRow key={e.id} entry={e} compact />)}</View>
        </Card>
      </Split>
    </Screen>
  );
}

function SampleHome() {
  const { entries } = useStore();
  const week = dated(entries).filter((e) => e.daysAgo < 7).length;
  const interview = JOBS.Interview[0];
  return (
    <Screen title={`Good to see you, ${PERSON.name.split(' ')[0]}.`} lede="A minute now saves an hour when you need a resume.">
      <Split
        side={<>
          <Card>
            <Label>Up next</Label>
            <T size="lg" bold>{interview.title}</T>
            <T size="sm" tone="soft">{interview.company} · {interview.note}</T>
            <Row><Link href="/prepare" asChild><Button>Prepare</Button></Link><Link href="/resume" asChild><Button quiet>Open resume</Button></Link></Row>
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
          <CompletionCard compact />
        </>}>
        <Composer />
        <Row gap={Spacing.three}>
          <Stat label="This week" value={count(week)} />
          <Stat label="Days in a row" value={`${streak(new Set(dated(entries).map((e) => e.daysAgo)))}`} note="best: 9" />
          <Stat label="In your log" value={`${entries.length + 15}`} note="since October" />
        </Row>
        <Card>
          <Row style={{ justifyContent: 'space-between' }}><T bold>Last 12 weeks</T><T size="xs" tone="soft">each square is a day</T></Row>
          <Heat />
        </Card>
        <Card>
          <Row style={{ justifyContent: 'space-between' }}><T bold>Latest entries</T><Link href="/log"><More>Open the log</More></Link></Row>
          <View>{entries.slice(0, 4).map((e) => <EntryRow key={e.id} entry={e} compact />)}</View>
        </Card>
      </Split>
    </Screen>
  );
}

const count = (n: number) => `${n} ${n === 1 ? 'entry' : 'entries'}`;

export default liveOr(LiveHome, SampleHome);
