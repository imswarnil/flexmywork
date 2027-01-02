// Next job: the front page of everything about the next one. Where each application stands, what to do now, a resume for each job, and what
// is new out there.
import { useRouter, type Href } from 'expo-router';
import { Fragment } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { PlanCard } from '@/components/dream/list';
import { Go } from '@/components/go-row';
import { JobWindows, Said, useBoard } from '@/components/jobs/board';
import { OpeningCard, savedAs } from '@/components/jobs/opening';
import { useOpenings } from '@/components/jobs/openings';
import { STATUS } from '@/components/jobs/status';
import { CompanyMark } from '@/components/marks';
import { useResumes } from '@/components/resume/use-resumes';
import { ago } from '@/components/shell';
import { Spot } from '@/components/tour';
import { Button, Divider, More, Notice, Panel, Pill, Row, Screen, Split, T } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { isPlan, nextUp, usePlans } from '@/data/journey';
import { JOB_STATUS } from '@/data/live';
import { doNext } from '@/data/next-job';
import { useStore } from '@/data/store';
import { useLoad } from '@/data/use-load';
import { useTheme } from '@/hooks/use-theme';

const STAGES = JOB_STATUS.filter((s) => s !== 'closed');
export default function NextJob() {
  const router = useRouter(), theme = useTheme(), { profile } = useStore(), b = useBoard(), openings = useOpenings(b.watches, b.alerts), resumes = useResumes().state.list, plansApi = usePlans(), plans = useLoad(() => plansApi.list());
  const plan = (plans.data?.goals ?? []).find((g) => isPlan(g) && g.status === 'open'), step = plan && nextUp(plan, 1)[0];
  const tailored = [...new Set([...resumes.flatMap((d) => (d.job?.id ? [d.job.id] : [])), ...b.jobs.filter((j) => j.resumeId).map((j) => j.id)])];
  const todo = doNext({ jobs: b.jobs, tailored, role: profile.targetRole ?? '', alerts: b.alerts.length, watches: b.watches.length, plan: plan && step ? { id: plan.id, title: plan.title, step: step.text } : undefined });
  const live = b.jobs.filter((j) => j.status !== 'closed').sort((x, y) => y.updatedAt.localeCompare(x.updatedAt)), fresh = openings.filter((o) => !savedAs(b.jobs, o)).slice(0, 3), docs = [...resumes].sort((x, y) => y.updatedAt - x.updatedAt).slice(0, 4);
  const toJob = (id: string) => router.navigate({ pathname: '/jobs', params: { job: id } });
  return (
    <Screen title="Next job" lede={profile.targetRole ? `On the way to ${profile.targetRole}.` : 'Everything about the next one, in one place.'} action={<Row><Button quiet icon="link" onPress={() => b.setAdding('By link')}>Add a job</Button><Button icon="scissors" onPress={() => router.navigate('/tailor')}>Tailor a resume</Button></Row>}>
      <Said board={b} />
      {b.loading ? <Notice loading shape="cards">Opening your jobs.</Notice> : b.error ? <Notice error={b.error} onRetry={b.reload} /> : <>
        <View style={styles.stages}>
          {STAGES.map((s) => { const n = b.jobs.filter((j) => j.status === s).length; return (
            <Pressable key={s} onPress={() => router.navigate('/jobs')} accessibilityRole="link" accessibilityLabel={`${STATUS[s].label}: ${n}`} style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.stage, { backgroundColor: hovered ? theme.hover : theme.raised, borderColor: theme.line }]}>
              <Row gap={7}><View style={[styles.dot, { backgroundColor: STATUS[s].color }]} /><T size="sm" tone="soft">{STATUS[s].label}</T></Row>
              <T size="xl" bold style={n === 0 && { color: theme.faint }}>{n}</T>
            </Pressable>
          ); })}
        </View>
        <Split sideWidth={340} side={<>
          <Panel icon="file-text" title="Resumes" note={docs.length ? undefined : 'Made from your log, in your own words.'} action={docs.length ? <Pressable onPress={() => router.navigate('/resume')} accessibilityRole="link"><More>All</More></Pressable> : undefined}>
            <View>{docs.map((d) => <Go key={d.id} icon={d.job ? 'scissors' : 'file-text'} title={d.name} note={`${d.job ? `For ${d.job.company || d.job.title}. ` : ''}Changed ${ago(new Date(d.updatedAt).toISOString())}`} onPress={() => router.navigate({ pathname: '/resume', params: { open: d.id } })} />)}</View>
            {!docs.length && <Row><Button quiet icon="plus" onPress={() => router.navigate('/resume')}>Make your first</Button></Row>}
          </Panel>
          {plan && <Panel icon="map" title="Your plan"><PlanCard plan={plan} onPress={() => router.navigate({ pathname: '/dream', params: { plan: plan.id } })} /></Panel>}
        </>}>
          <Spot name="next"><Panel icon="zap" title="Do next" note="From what you saved, the nearest thing first.">
            <View>{todo.map((x, i) => <Fragment key={x.id}>{i > 0 && <Divider />}<Go icon={x.icon} tone={i === 0 ? 'accent' : undefined} title={x.title} note={x.note} onPress={() => router.navigate(x.href as Href)} /></Fragment>)}</View>
          </Panel></Spot>
          {live.length > 0 && <Panel icon="target" title="Applications" action={<Pressable onPress={() => router.navigate('/jobs')} accessibilityRole="link"><More>Open the board</More></Pressable>}>
            <View>
              {live.slice(0, 5).map((j, i) => (
                <Fragment key={j.id}>{i > 0 && <Divider />}
                  <Pressable onPress={() => toJob(j.id)} accessibilityRole="link" accessibilityLabel={`${j.title}, ${STATUS[j.status].label}`} style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.job, hovered && { backgroundColor: theme.hover }]}>
                    <CompanyMark name={j.company || j.title} icon={b.icons[j.company.toLowerCase()]} size={32} />
                    <View style={styles.words}><T bold numberOfLines={1}>{j.title}</T><T size="sm" tone="soft" numberOfLines={1}>{[j.company, j.place].filter(Boolean).join(' · ')}</T></View>
                    <Pill dot={STATUS[j.status].color}>{STATUS[j.status].label}</Pill>
                  </Pressable></Fragment>
              ))}
            </View>
          </Panel>}
          {fresh.length > 0 && <>
            <Row style={styles.between}><T size="lg" bold accessibilityRole="header">New for you</T><Pressable onPress={() => router.navigate('/discover')} accessibilityRole="link"><More>Discover</More></Pressable></Row>
            {fresh.map((o) => <OpeningCard key={o.key} o={o} onSaved={b.onSaved} onApply={b.apply} onPlan={(job) => router.navigate({ pathname: '/dream', params: { make: '1', job: job.id } })} />)}
          </>}
        </Split>
      </>}
      <JobWindows board={b} onJob={(job) => toJob(job.id)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  stages: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two + 2 },
  stage: { flexGrow: 1, flexBasis: 140, borderWidth: 1, borderRadius: Radius.card, paddingVertical: Spacing.two + 4, paddingHorizontal: Spacing.three, gap: 2 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  job: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: 10, paddingHorizontal: 8, marginHorizontal: -8, borderRadius: Radius.control },
  words: { flex: 1, minWidth: 0, gap: 1 },
  between: { justifyContent: 'space-between' },
});
