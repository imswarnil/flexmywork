// What to learn next: the skills your saved jobs and dream roles ask for that your log does not show
// yet, and the ones it does. Both lists come from the plan, which is worked out from the person's
// own rows; nothing here is guessed. A guest sees the made-up person's.
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { dateLabel } from '@/components/date-field';
import { SkillIcon } from '@/components/skill-icon';
import { Button, Card, Label, Notice, Pill, Progress, Row, Screen, Split, T } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { useMore } from '@/data/more';
import { useLoad } from '@/data/use-load';

const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

export default function Learn() {
  const router = useRouter();
  const more = useMore();
  const { data: plan, loading, error, reload } = useLoad(() => more.plan());
  const action = <Row><Button quiet iconAfter="arrow-right" onPress={() => router.navigate('/goals')}>Your goals</Button><Button iconAfter="arrow-right" onPress={() => router.navigate('/roadmap')}>Your plan</Button></Row>;
  const lede = 'The gap between what your log shows and the jobs you want.';
  if (loading && !plan) return <Screen title="What to learn next" lede={lede}><Notice loading>Reading your log and your saved jobs.</Notice></Screen>;
  if (!plan) return <Screen title="What to learn next" lede={lede}><Notice error={error ?? 'We could not work it out.'} onRetry={reload} /></Screen>;
  const max = Math.max(1, ...plan.have.map((s) => s.count));
  const why = (m: (typeof plan.missing)[number]) => [m.jobs ? `asked for in ${n(m.jobs, 'saved job')}` : '', m.watches ? `in ${n(m.watches, 'dream role')}` : '', m.wantToLearn ? 'you marked it as one to learn' : ''].filter(Boolean).join(', ');
  return (
    <Screen title="What to learn next" lede={lede} action={action}>
      <Split
        side={<>
          <Card>
            <Label>Where you are heading</Label>
            <T size="lg" bold>{plan.goal.title || 'No goal yet'}</T>
            <T size="sm" tone="soft">{plan.goal.title ? 'What you want next. The skills here are measured against the jobs you saved for it.' : 'Set the role you want in your profile, or add a goal, and this page aims at it.'}</T>
            {!plan.goal.title && <Row><Button quiet icon="target" onPress={() => router.navigate('/goals')}>Add a goal</Button></Row>}
          </Card>
          <Card>
            <Label>Worked out from</Label>
            <T size="sm" tone="soft">{n(plan.basis.entries, 'entry', 'entries')} in your log, {n(plan.basis.jobs, 'saved job')} and {n(plan.basis.watches, 'dream role')}. Nothing is guessed: a skill counts when an entry names it.</T>
            <Row><Button quiet icon="link" onPress={() => router.navigate({ pathname: '/jobs', params: { view: 'find-by-link' } })}>Save a job</Button><Button quiet icon="star" onPress={() => router.navigate('/dream')}>Dream roles</Button></Row>
          </Card>
        </>}>
        <Card>
          <Row style={styles.between}><Label>Not in your log yet</Label><T size="xs" tone="soft">{n(plan.missing.length, 'skill')}</T></Row>
          {plan.missing.length === 0 && <T size="sm" tone="soft">{plan.basis.jobs + plan.basis.watches === 0 ? 'Save a job or add a dream role, and the skills it asks for that your log does not show are listed here.' : 'Nothing is missing: your log shows every skill your saved jobs and dream roles ask for.'}</T>}
          {plan.missing.map((m) => (
            <Row key={m.name} style={styles.row}>
              <SkillIcon name={m.name} icon={m.icon} size={18} />
              <View style={styles.flex}><T bold>{m.name}</T><T size="xs" tone="soft">{why(m) ? `${why(m)[0].toUpperCase()}${why(m).slice(1)}.` : 'Not seen in your log.'}</T></View>
              {m.wantToLearn && <Pill dot={Brand.sun}>To learn</Pill>}
            </Row>
          ))}
          {plan.missing.length > 0 && <Row><Button quiet icon="map" onPress={() => router.navigate('/roadmap')}>See the steps in your plan</Button></Row>}
        </Card>
        <Card>
          <Row style={styles.between}><Label>What your log already shows</Label><T size="xs" tone="soft">{n(plan.have.length, 'skill')}</T></Row>
          {plan.have.length === 0 && <T size="sm" tone="soft">Nothing yet. Name the skills you used when you write an entry, and they are counted here.</T>}
          {plan.have.slice(0, 12).map((s) => (
            <View key={s.name} style={styles.have}>
              <Row style={styles.between}><Row gap={6}><SkillIcon name={s.name} icon={s.icon} size={14} /><T size="sm">{s.name}</T>{s.asked > 0 && <Pill dot={Brand.teal}>Asked for</Pill>}</Row><T size="xs" tone="soft">{n(s.count, 'entry', 'entries')}{s.lastUsed ? `, last ${dateLabel(s.lastUsed)}` : ''}</T></Row>
              <Progress value={s.count / max} color={Brand.orange} />
            </View>
          ))}
          {plan.have.length > 12 && <T size="xs" tone="soft">and {plan.have.length - 12} more, in Skills.</T>}
        </Card>
      </Split>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  between: { justifyContent: 'space-between', gap: Spacing.three },
  row: { flexWrap: 'nowrap', gap: Spacing.two + 2, paddingVertical: 4 },
  have: { gap: 5 },
});
