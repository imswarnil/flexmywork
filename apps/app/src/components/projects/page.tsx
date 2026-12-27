// One project in full, told as a short case study: its pictures, the problem, what was done, what came of
// it and what was learned, with the log entries filed under it. Parts nobody filled in are not shown;
// one card at the end says what could still be added.
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { BoostEntry } from '@/components/boost/entry';
import { RemoveAsk } from '@/components/forms';
import { Icon, type IconName } from '@/components/icon';
import { EntryRow } from '@/components/log';
import { CompanyMark, ProjectMark } from '@/components/marks';
import { SkillIcon } from '@/components/skill-icon';
import { Button, Card, Done, Label, More, Notice, Pill, Row, Screen, Segmented, Split, T, useView } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { publicName, type Project } from '@/data/live';
import { projectIndustry } from '@/data/industries';
import { filedUnder, useNext, useWorkData } from '@/data/next';
import { KIND_ICON, KIND_NAME, kindOf, lasted, when } from '@/data/project';
import { shortDay } from '@/data/sample';
import { useStore } from '@/data/store';
import { useLoad } from '@/data/use-load';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';
import { config } from '@/lib/config';

import { holdsFigure } from '../../../../../services/app/src/results.mjs';

import { StatusPill } from './card';
import { Carousel } from './carousel';
import { ProjectEditor, type Part } from './editor';
import { FeatureList } from './features';
import { LinkButtons } from './links';
import { PlanBoard } from './plan/board';
import { ProblemAndResult } from './results';
import { WebsiteCard } from './website-card';

const day = (iso: string) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const AT: Record<string, Part> = { story: 'Story', has: 'What it has', pictures: 'Pictures and icon', result: 'Problem and result' };

function Fact({ icon, children }: { icon: IconName; children: string }) {
  return <View style={styles.fact}><Icon name={icon} size={14} tone="soft" /><T size="sm" style={styles.flex}>{children}</T></View>;
}
function Lines({ lines, icon }: { lines: string[]; icon?: IconName }) {
  const theme = useTheme();
  return <View style={styles.lines}>{lines.map((l) => <View key={l} style={styles.line}>{icon ? <Icon name={icon} size={15} color={theme.accent} style={styles.tick} /> : <View style={[styles.bullet, { backgroundColor: theme.textSecondary }]} />}<T style={styles.flex}>{l}</T></View>)}</View>;
}

const VIEWS = ['Case study', 'Plan'] as const;
export function ProjectPage({ id, edit, proof }: { id: string; /** The entry a new result starts from. */ proof?: string; /** Which part of the form is open, or none. */ edit?: string }) {
  const router = useRouter();
  const next = useNext();
  const work = useWorkData();
  const { entries } = useStore();
  const { data: full, loading, error, reload } = useLoad(() => next.project(id), id);
  const files = useLoad(() => next.files('project-image'), 'project-image');
  const [view, setView] = useView(VIEWS);
  const [saved, setSaved] = useState(false);
  useEffect(() => { track('project_opened'); }, [id]);
  const back = () => router.setParams({ project: undefined, edit: undefined, proof: undefined, view: undefined });
  const all = <Button quiet icon="arrow-left" onPress={back}>All projects</Button>;
  if (loading && !full) return <Screen title="Project" lede="One moment." action={all}><Notice loading shape="page">Loading the project.</Notice></Screen>;
  if (!full) return <Screen title="Project" lede="We could not open it." action={all}><Notice error={error ?? 'That project is no longer here.'} onRetry={reload} /></Screen>;
  const p = full.project, company = full.company;
  if (edit) return (
    <Screen title={p.name} lede="Everything kept about this project." action={all}>
      <ProjectEditor full={full} first={AT[edit]} proof={proof} canUpload={files.data?.on !== false} onCancel={() => router.setParams({ edit: undefined, proof: undefined })} onDone={() => { setSaved(true); reload(); router.setParams({ edit: undefined, proof: undefined }); }} />
    </Screen>
  );
  // A guest's own entries are only on screen, so they are counted here; a signed-in person's come with the project.
  const mine = filedUnder(entries, p);
  const filed = work.live ? full.entries : { count: mine.length, firstDate: '', lastDate: '', latest: mine.slice(0, 5), figures: mine.filter((e) => holdsFigure(e.text)).slice(0, 5) };
  const span = work.live ? [day(filed.firstDate), day(filed.lastDate)].filter(Boolean) : mine.length ? [shortDay(Math.max(...mine.map((e) => e.daysAgo))), shortDay(Math.min(...mine.map((e) => e.daysAgo)))] : [];
  const kind = kindOf(p), dates = when(p), long = lasted(p);
  const about = p.about !== p.summary ? p.about : '';
  const missing: [string, string, IconName][] = [
    ...(p.images.length ? [] : [['Pictures', 'pictures', 'image'] as [string, string, IconName]]),
    ...(p.highlights.length ? [] : [['What you did', 'story', 'check'] as [string, string, IconName]]),
    ...(p.learned ? [] : [['What you learned', 'story', 'book-open'] as [string, string, IconName]]), ...(p.features.length ? [] : [['Features', 'has', 'list'] as [string, string, IconName]]), ...(p.linkList.length ? [] : [['GitHub or a link', 'has', 'github'] as [string, string, IconName]]),
  ];
  return (
    <Screen title={p.name} lede={p.summary || p.about || 'No description yet.'} action={<Row>{all}<Button icon="edit-2" onPress={() => router.setParams({ edit: '1' })}>Edit</Button></Row>}>
      {saved && <Done>Saved.</Done>}
      <Row><Segmented options={VIEWS} value={view} onChange={setView} icons={{ 'Case study': 'book-open', Plan: 'columns' }} /></Row>
      {view === 'Plan' ? <PlanBoard full={full} canUpload={files.data?.on !== false} onChanged={reload} /> : <Split
        side={<>
          <Card>
            <Row gap={Spacing.two + 4} style={styles.nowrap}><ProjectMark project={p} size={48} /><Row style={styles.flex} gap={6}><Pill icon={KIND_ICON[kind]}>{KIND_NAME[kind]}</Pill><StatusPill status={p.status} /></Row></Row>
            {company && <Pressable onPress={() => router.navigate({ pathname: '/companies', params: { company: company.id } })} accessibilityRole="link" style={styles.fact}><CompanyMark name={company.name} icon={company.icon} size={20} /><T size="sm" bold style={styles.flex}>{company.name}</T>{company.confidential && <Icon name="lock" size={13} tone="soft" />}<Icon name="chevron-right" size={14} tone="soft" /></Pressable>}
            {dates !== '' && <Fact icon="calendar">{dates}</Fact>}
            {long !== '' && <Fact icon="clock">{p.end || p.status === 'shipped' ? long : `${long} so far`}</Fact>}
            {projectIndustry(p, company ?? undefined) !== '' && <Fact icon="globe">{projectIndustry(p, company ?? undefined)}</Fact>}
            {p.role !== '' && <Fact icon="user">{p.role}</Fact>}
            {p.teamSize !== null && <Fact icon="users">{p.teamSize === 1 ? 'On your own' : `A team of ${p.teamSize}`}</Fact>}
            {company?.confidential && <T size="xs" tone="soft">{company.name} is confidential. Outside your log this is written as &quot;a project at {publicName(company)}&quot;.</T>}
          </Card>
          {p.tech.length > 0 && <Card><Label>Skills</Label><Row gap={6}>{p.tech.map((t) => <Pill key={t} lead={<SkillIcon name={t} size={13} />}>{t}</Pill>)}</Row></Card>}
          {!config.self && <WebsiteCard project={p as Project} hidden={!!company?.confidential} />}
          <BoostEntry project={p} hidden={!!company?.confidential} />
          <Card><RemoveAsk what={p.name} note="No entry is deleted." onRemove={async () => { const said = await work.removeProject(p.id); if (!said) back(); return said; }} /></Card>
        </>}>
        <ProblemAndResult project={p} figures={filed.figures} onEdit={(from) => router.setParams({ edit: 'result', proof: from })} />
        {p.images.length > 0 && <Card pad={false} style={styles.clip}><Carousel images={p.images} name={p.name} /></Card>}
        {p.linkList.length > 0 && <LinkButtons links={p.linkList} />}
        {(about || p.features.length > 0 || p.highlights.length > 0 || p.learned) && (
          <Card style={styles.story}>
            {about !== '' && <View style={styles.part}><Label>What it is</Label><T>{about}</T></View>}
            {p.features.length > 0 && <View style={styles.part}><Label>Features</Label><FeatureList features={p.featureList} images={p.images} /></View>}
            {p.highlights.length > 0 && <View style={styles.part}><Label>What I did</Label><Lines lines={p.highlights} icon="check" /></View>}
            {p.learned !== '' && <View style={styles.part}><Label>What I learned</Label><T>{p.learned}</T></View>}
          </Card>
        )}
        {missing.length > 0 && <Card><Label>Tell more of it</Label><Row>{missing.map(([words, part, icon]) => <Pill key={words} icon={icon} onPress={() => router.setParams({ edit: part })}>{words}</Pill>)}</Row></Card>}
        <Card>
          <Row style={styles.between}><Label>From your log</Label><T size="xs" tone="soft">{filed.count} {filed.count === 1 ? 'entry' : 'entries'}{span.length ? `, ${span[0] === span[1] || span.length === 1 ? span[0] : `${span[0]} to ${span[1]}`}` : ''}</T></Row>
          {filed.latest.length === 0 && <T size="sm" tone="soft">No entries yet. Pick this project when you write one, and it shows up here.</T>}
          <View>{filed.latest.map((e, i) => <EntryRow key={e.id} entry={e} compact dated last={i === filed.latest.length - 1} />)}</View>
          {filed.count > 0 && <Pressable onPress={() => router.navigate('/log')} accessibilityRole="link"><More>Open the log</More></Pressable>}
        </Card>
      </Split>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  nowrap: { flexWrap: 'nowrap' },
  between: { justifyContent: 'space-between', gap: Spacing.three },
  clip: { overflow: 'hidden' },
  fact: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: 3 },
  story: { gap: Spacing.four },
  part: { gap: 6 },
  lines: { gap: Spacing.two },
  line: { flexDirection: 'row', gap: Spacing.two + 2 },
  tick: { marginTop: 5 },
  bullet: { width: 5, height: 5, borderRadius: 3, marginTop: 10, marginHorizontal: 5 },
});
