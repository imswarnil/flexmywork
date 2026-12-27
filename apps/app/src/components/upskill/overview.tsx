// The first tab: what is going on, the dates coming, and what we would look at next with the reason, taken
// from the person's own saved jobs, companies followed, goals and log.
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { dateLabel } from '@/components/date-field';
import { SkillIcon } from '@/components/skill-icon';
import { Button, More, Notice, Panel, Row, Split, Stat, T, Warn } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Idea } from '@/data/upskill';
import { datesOf, daysTo, inDays, practised, whyOf } from '@/data/upskill-plan';

import { ItemCard } from './item-card';
import { Reasons } from './reasons';
import type { UpskillList } from './use-list';

const FEW = 4;
function Ideas({ list }: { list: UpskillList }) {
  const theme = useTheme(), router = useRouter(), [all, setAll] = useState(false), [busy, setBusy] = useState(''), [problem, setProblem] = useState<string | null>(null);
  const { ideas, basis } = list;
  const add = async (i: Idea, status: 'planned' | 'doing') => { setBusy(i.name); const out = await list.save({ name: i.name, kind: 'skill', status, reasons: i.reasons }); setBusy(''); setProblem(typeof out === 'string' ? out : null); };
  const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
  return (
    <Panel icon="compass" title="What to learn next" note={basis ? `From ${n(basis.jobs, 'saved job')}, ${n(basis.watches, 'company', 'companies')}, ${n(basis.goals, 'goal')} and ${n(basis.entries, 'entry', 'entries')}` : undefined}>
      {list.thinking && <T size="sm" tone="soft">Reading your jobs and your log.</T>}
      {list.unread && <Warn>{list.unread}</Warn>}
      {!list.thinking && !list.unread && ideas.length === 0 && <>
        <T size="sm" tone="soft">{basis && basis.jobs + basis.watches + basis.goals === 0 ? 'Save a job, follow a company or start a plan. We then list the skills they ask for that your log does not show.' : 'Nothing is missing. What your jobs and goals ask for is in your log or in your list already.'}</T>
        <Row><Button quiet icon="briefcase" onPress={() => router.navigate('/jobs')}>Jobs</Button><Button quiet icon="star" onPress={() => router.navigate({ pathname: '/jobs', params: { view: 'companies' } })}>Companies</Button><Button quiet icon="flag" onPress={() => router.navigate('/goals')}>Goals</Button></Row>
      </>}
      {(all ? ideas : ideas.slice(0, FEW)).map((i) => (
        <View key={i.name} style={[styles.idea, { borderColor: theme.line }]}>
          <SkillIcon name={i.name} icon={i.icon} size={36} />
          <View style={styles.words}><T bold>{i.name}</T><T size="sm" tone="soft">{whyOf(i)}</T><Reasons reasons={i.reasons.filter((r) => r.kind !== 'self')} /></View>
          <Row><Button quiet icon="plus" disabled={busy === i.name} label={`Plan ${i.name}`} onPress={() => add(i, 'planned')}>Plan it</Button><Button quiet icon="play" disabled={busy === i.name} label={`Start ${i.name}`} onPress={() => add(i, 'doing')}>Start</Button></Row>
        </View>
      ))}
      {problem && <Warn>{problem}</Warn>}
      {ideas.length > FEW && <More onPress={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${ideas.length}`}</More>}
    </Panel>
  );
}

export function Overview({ list, onOpen, onAdd, go }: { list: UpskillList; onOpen: (id: string) => void; onAdd: () => void; go: (tab: 'In progress' | 'Certificates' | 'Done') => void }) {
  const theme = useTheme(), { items } = list, doing = items.filter((i) => i.status === 'doing'), dates = datesOf(items);
  const exam = dates.find((d) => d.what === 'Exam' && daysTo(d.date)! >= 0), hours = items.reduce((sum, i) => sum + practised(i), 0), done = items.filter((i) => i.status === 'done');
  return (
    <>
      {items.length > 0 && <Row style={styles.stats} gap={Spacing.three}>
        <Stat icon="play" label="In progress" value={String(doing.length)} note={`${items.filter((i) => i.status === 'planned').length} planned`} onPress={() => go('In progress')} />
        <Stat icon="calendar" label="Next exam" value={exam ? String(daysTo(exam.date)) : '-'} note={exam ? `${daysTo(exam.date) === 1 ? 'day' : 'days'} to go, ${dateLabel(exam.date)}` : 'No date set'} onPress={() => go('Certificates')} />
        <Stat icon="clock" label="Hours practised" value={String(Math.round(hours * 10) / 10)} note="From your practice logs" />
        <Stat icon="check-circle" label="Done" value={String(done.length)} note={done[0] ? `Last: ${done[0].name}` : 'Nothing finished yet'} onPress={() => go('Done')} />
      </Row>}
      <Split side={<Panel icon="calendar" title="Dates coming">
        {dates.length === 0 && <T size="sm" tone="soft">No dates yet. Give something a target or an exam date, and it shows here.</T>}
        {dates.slice(0, 6).map((d) => { const n = daysTo(d.date)!; return (
          <Pressable key={d.item.id + d.what} onPress={() => onOpen(d.item.id)} accessibilityRole="button" accessibilityLabel={`${d.item.name}, ${d.what.toLowerCase()} ${inDays(n)}. Open`} style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.date, hovered && { backgroundColor: theme.hover }]}>
            <View style={styles.flex}><T size="sm" bold>{d.item.name}</T><T size="xs" tone="soft">{d.what}, {dateLabel(d.date)}</T></View><T size="xs" style={n < 0 ? { color: theme.danger } : undefined}>{inDays(n)}</T>
          </Pressable>); })}
      </Panel>}>
        {doing.length === 0
          ? <Notice flexa="idle" title="Nothing in progress" action={<Button icon="plus" onPress={onAdd}>Add one</Button>}>Pick something below, or add a skill or a certificate of your own.</Notice>
          : doing.map((i) => <ItemCard key={i.id} item={i} list={list} onOpen={() => onOpen(i.id)} />)}
        <Ideas list={list} />
      </Split>
    </>
  );
}
const styles = StyleSheet.create({
  stats: { alignItems: 'stretch' },
  flex: { flex: 1, minWidth: 0 },
  idea: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: Spacing.two + 4, borderTopWidth: 1, paddingTop: Spacing.three },
  words: { flex: 1, flexBasis: 220, minWidth: 0, gap: 5 },
  date: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: 6, marginHorizontal: -6, borderRadius: Radius.control },
});
