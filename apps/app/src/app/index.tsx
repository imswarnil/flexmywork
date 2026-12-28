// Home: today at a glance. Everything on it is counted from what this person has saved; a part with
// nothing to say is left out.
import { Link, useRouter, type Href } from 'expo-router';
import { Fragment } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { PromotedCard } from '@/components/boost/promoted';
import { CompletionCard } from '@/components/completion';
import { FirstSteps, useFirstSteps } from '@/components/first-steps';
import type { IconName } from '@/components/icon';
import { Icon } from '@/components/icon';
import { Composer, EntryRow, Heat } from '@/components/log';
import { LogHelpers } from '@/components/log/helpers';
import { Skeleton } from '@/components/skeleton';
import { Button, Divider, More, Notice, Panel, Row, Screen, Split, Stat, T, Tile } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useGlance, type Glance } from '@/data/glance';
import { useInbox } from '@/data/inbox';
import { dated } from '@/data/span';
import { useStore } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Days in a row with an entry, counted back from today (or from yesterday, if today is still empty). */
function streak(days: Set<number>) {
  let n = 0;
  for (let d = days.has(0) ? 0 : 1; days.has(d); d++) n++;
  return n;
}
function hello(name: string) {
  const hour = new Date().getHours();
  const part = hour < 5 ? 'Good evening' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  return name ? `${part}, ${name}` : part;
}

/** One line that leads somewhere. */
function Go({ icon, tone, title, note, onPress }: { icon: IconName; tone?: 'accent' | 'ok' | 'info'; title: string; note?: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="link" style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.go, hovered && { backgroundColor: theme.hover }]}>
      <Tile icon={icon} tone={tone} />
      <View style={styles.flex}><T bold numberOfLines={1}>{title}</T>{!!note && <T size="sm" tone="soft" numberOfLines={2}>{note}</T>}</View>
      <Icon name="chevron-right" size={16} color={theme.faint} />
    </Pressable>
  );
}

/** What waits for an answer: interviews coming up and news not read yet. Not there when nothing waits. */
function NeedsYou({ glance }: { glance: Glance | null }) {
  const router = useRouter();
  const inbox = useInbox();
  const interviews = (glance?.interviews ?? []).slice(0, 2);
  const notes = inbox.notes.filter((n) => !n.read).slice(0, 3);
  const total = interviews.length + notes.length;
  if (!total) return null;
  return (
    <Panel icon="bell" title="Needs you" note={count(total, 'thing', 'things')}>
      <View>
        {interviews.map((j, i) => <Fragment key={j.key}>{i > 0 && <Divider />}<Go icon="mic" tone="accent" title={`Interview: ${j.title}`} note={`${j.company}. See what your log says about it.`} onPress={() => router.navigate('/prepare')} /></Fragment>)}
        {notes.map((n, i) => <Fragment key={n.id}>{i + interviews.length > 0 && <Divider />}<Go icon={n.kind === 'talk' || n.kind === 'support' ? 'message-square' : 'info'} tone="info" title={n.title} note={n.text} onPress={() => { inbox.markRead([n.id]); if (n.kind === 'support') inbox.setHelpOpen(true); else if (n.link) router.navigate(n.link as Href); }} /></Fragment>)}
      </View>
    </Panel>
  );
}

function NextJob({ glance }: { glance: Glance }) {
  const theme = useTheme();
  const stages = [['Saved', glance.saved], ['Applied', glance.applied], ['Interview', glance.interview], ['Offer', glance.offer]] as const;
  const any = stages.some(([, n]) => n > 0);
  return (
    <Panel icon="target" title="Next job" note={any ? undefined : 'Save a job from its link and keep track of where it stands.'} action={any ? <Link href="/jobs"><More>Jobs</More></Link> : undefined}>
      {any && <View style={styles.stages}>{stages.map(([name, n]) => <View key={name} style={[styles.stage, { backgroundColor: theme.sunken }]}><T size="xl" bold mono style={n === 0 && { color: theme.faint }}>{n}</T><T size="xs" tone="soft" numberOfLines={1} style={styles.stageName}>{name}</T></View>)}</View>}
      <Row><Link href={{ pathname: '/jobs', params: { view: 'applications', add: 'link' } }} asChild><Button quiet icon="link">Add a job by link</Button></Link><Link href="/roadmap" asChild><Button quiet icon="map">Your plan</Button></Link></Row>
    </Panel>
  );
}

export default function Home() {
  const router = useRouter();
  const { entries, profile, loading, more, failed, error, reload } = useStore();
  const glance = useGlance();
  const steps = useFirstSteps(glance);
  const days = dated(entries);
  const today = days.filter((e) => e.daysAgo === 0).length;
  const week = days.filter((e) => e.daysAgo < 7).length;
  const before = days.filter((e) => e.daysAgo >= 7 && e.daysAgo < 14).length;
  const row = streak(new Set(days.map((e) => e.daysAgo)));
  const date = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  const says = loading ? '' : today ? ` ${count(today, 'entry', 'entries')} written today.` : ' Nothing written yet today.';
  return (
    <Screen title={hello(profile.name.split(' ')[0])} lede={`${date}.${says}`} action={<Row><Link href="/ask" asChild><Button quiet icon="message-circle">Ask your log</Button></Link><Link href="/resume" asChild><Button quiet icon="file-text">Resumes</Button></Link></Row>}>
      {failed && <Notice error={error} onRetry={reload} />}
      {loading ? <Skeleton shape="home" label="Loading your log" /> : <>
      <Row gap={Spacing.three} style={styles.stats}>
        <Stat icon="edit-3" label="This week" value={`${week}`} note={before ? `${before} the week before` : count(week, 'entry', 'entries')} onPress={() => router.navigate('/log')} />
        <Stat icon="zap" label="Days in a row" value={`${row}`} note={row && !today ? 'write today to keep it' : 'with an entry'} onPress={() => router.navigate('/log')} />
        <Stat icon="book" label="In your log" value={`${entries.length}${more ? '+' : ''}`} note="everything is built from it" onPress={() => router.navigate('/log')} />
        {glance && <Stat icon="target" label="Jobs in play" value={`${glance.saved + glance.applied + glance.interview + glance.offer}`} note={glance.interview ? count(glance.interview, 'interview', 'interviews') : 'saved from a link'} onPress={() => router.navigate('/jobs')} />}
      </Row>
      <Split
        side={<>
          <Panel icon="calendar" title="Last 12 weeks" note="Each square is a day."><Heat /></Panel>
          {glance && <NextJob glance={glance} />}
          {!steps && <CompletionCard compact />}
          <PromotedCard />
        </>}>
        <Composer />
        <LogHelpers />
        {steps && <FirstSteps state={steps} />}
        <NeedsYou glance={glance} />
        <Panel icon="clock" title="Latest entries" action={<Link href="/log"><More>Open the log</More></Link>}>
          {entries.length === 0 && <T tone="soft">Nothing yet. Write your first entry above.</T>}
          <View>{entries.slice(0, 5).map((e, i, all) => <EntryRow key={e.id} entry={e} compact dated last={i === all.length - 1} />)}</View>
        </Panel>
      </Split>
      </>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  stats: { alignItems: 'stretch' },
  go: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 8, marginHorizontal: -8, borderRadius: Radius.control },
  stageName: { fontSize: 12.5 },
  stages: { flexDirection: 'row', gap: 6 },
  stage: { flex: 1, minWidth: 0, borderRadius: Radius.control, paddingVertical: 8, paddingHorizontal: 7 },
});
