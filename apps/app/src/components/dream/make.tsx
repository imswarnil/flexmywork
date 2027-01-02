// A plan for one job, or for a company before there is a job: made at once from what they ask for and what the log shows. The day, the hours
// and the skills can be changed, and the plan is made again around them.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { DateField } from '@/components/date-field';
import { formStyles } from '@/components/forms';
import { Review } from '@/components/plan/review';
import { SkillIcon } from '@/components/skill-icon';
import { Button, Card, Notice, Pill, Row, T, Warn } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { todayIso, usePlans, type Ask } from '@/data/journey';
import type { Job } from '@/data/live';
import type { Watch } from '@/data/more';
import { useLoad } from '@/data/use-load';

const HOURS = [3, 6, 10, 20] as const;
type Props = { job?: Job; watch?: Watch; onDone: (id: string) => void; onCancel: () => void; /** To paste the posting, when a job was saved without it. */ onJob: (id: string) => void };
export function MakePlan({ job, watch, onDone, onCancel, onJob }: Props) {
  const plans = usePlans(), [target, setTarget] = useState(''), [hours, setHours] = useState<number>(6), [learn, setLearn] = useState<string[]>([]);
  const link = job ? { jobId: job.id } : { watchId: watch!.id }, ask: Ask = { situation: 'job', role: '', target, hours, learn, ...link };
  const { data, setData, loading, error, reload } = useLoad(() => plans.draft(ask), JSON.stringify(ask));
  if (!data) return <Card><Notice loading={loading} error={error} onRetry={reload}>Reading what they ask for.</Notice>{!!error && <Row><Button quiet onPress={onCancel}>Back</Button></Row>}</Card>;
  const { missing, have } = data.basis, now = data.draft.skills, toggle = (name: string) => { const next = now.includes(name) ? now.filter((x) => x !== name) : [...now, name].slice(0, 6); if (next.length) setLearn(next); };
  return (
    <Review key={JSON.stringify(ask)} made={data} ask={ask} onMade={setData} link={link} onDone={onDone} onCancel={onCancel}>
      {job && !job.hasText && <Warn>{`We have only the title of this job, so we cannot see what it asks for. Paste its description first and the plan gets better.`}</Warn>}
      {job && !job.hasText && <Row><Button quiet icon="clipboard" onPress={() => onJob(job.id)}>Paste the description</Button></Row>}
      {have.length > 0 && <Row gap={6}><T size="sm" tone="soft">You can show:</T>{have.slice(0, 8).map((m) => <Pill key={m.name} dot={Brand.teal} lead={<SkillIcon name={m.name} size={12} />}>{m.name}</Pill>)}</Row>}
      {missing.length > 0 && <View style={styles.set}>
        <T size="sm" bold>What to work on</T>
        <T size="xs" tone="soft">They ask for these and your log does not show them. Pick up to six.</T>
        <Row gap={6}>{missing.map((m) => <Pill key={m.name} selected={now.includes(m.name)} onPress={() => toggle(m.name)} lead={<SkillIcon name={m.name} size={12} />}>{m.name}</Pill>)}</Row>
      </View>}
      <View style={formStyles.grid}>
        <DateField label="By when" value={target} onChange={(v) => setTarget(v && v <= todayIso() ? '' : v)} placeholder="We suggest a day" emptyLabel="Suggest one" box={formStyles.half} />
        <View style={[styles.set, formStyles.half]}><T size="sm" bold>Hours a week</T><Row gap={6}>{HOURS.map((h) => <Pill key={h} selected={hours === h} onPress={() => setHours(h)}>{h === 20 ? '20 or more' : `${h}`}</Pill>)}</Row></View>
      </View>
      {!!error && <Warn>{error}</Warn>}
    </Review>
  );
}
const styles = StyleSheet.create({ set: { gap: Spacing.two } });
