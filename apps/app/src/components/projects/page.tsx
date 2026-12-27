// One project in full, told as a short case study with a place for each part: its links, the problem, the process, the features,
// the outcome and what was learned, with its tools beside it and the log entries filed under it. An empty place asks for what
// belongs there. The form opens over the page (?edit=<part>).
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { BoostButton, BoostEntry } from '@/components/boost/entry';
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
import { GROUPS, GROUP_NAME, guessGroup } from '@/data/skill-groups';
import { logoOf } from '@/data/skill-list';
import { useStore } from '@/data/store';
import { useLoad } from '@/data/use-load';
import { track } from '@/lib/analytics';
import { config } from '@/lib/config';

import { holdsFigure } from '../../../../../services/app/src/results.mjs';

import { StoryCard } from './assist';
import { StatusPill } from './card';
import { Carousel } from './carousel';
import { ProjectEditor, type Part } from './editor';
import { FeatureList } from './features';
import { LinkButtons } from './links';
import { PlanBoard } from './plan/board';
import { Outcome } from './results';
import { Section, Steps } from './section';
import { WebsiteCard } from './website-card';

const day = (iso: string) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const AT: Record<string, Part> = { problem: 'Problem', process: 'Process', features: 'Features', outcome: 'Outcome', links: 'Links and tools', pictures: 'Pictures', story: 'Process', has: 'Features', result: 'Outcome' };   // the last three are older addresses
const KEY = Object.fromEntries(Object.entries(AT).reverse().map(([k, part]) => [part, k])) as Record<Part, string>;

function Fact({ icon, children }: { icon: IconName; children: string }) {
  return <View style={styles.fact}><Icon name={icon} size={14} tone="soft" /><T size="sm" style={styles.flex}>{children}</T></View>;
}
/** What it was made with, sorted the way skills are. */
function Tools({ names }: { names: string[] }) {
  const groups = GROUPS.map((g) => ({ g, list: names.filter((n) => guessGroup(n, !!logoOf(n)) === g) })).filter((x) => x.list.length);
  return <>{groups.map(({ g, list }) => <View key={g} style={styles.group}>{groups.length > 1 && <T size="xs" tone="soft">{GROUP_NAME[g]}</T>}<Row gap={6}>{list.map((t) => <Pill key={t} lead={<SkillIcon name={t} size={13} />}>{t}</Pill>)}</Row></View>)}</>;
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
  // A guest's own entries are only on screen, so they are counted here; a signed-in person's come with the project.
  const mine = filedUnder(entries, p);
  const filed = work.live ? full.entries : { count: mine.length, firstDate: '', lastDate: '', latest: mine.slice(0, 5), figures: mine.filter((e) => holdsFigure(e.text)).slice(0, 5) };
  const span = work.live ? [day(filed.firstDate), day(filed.lastDate)].filter(Boolean) : mine.length ? [shortDay(Math.max(...mine.map((e) => e.daysAgo))), shortDay(Math.min(...mine.map((e) => e.daysAgo)))] : [];
  const kind = kindOf(p), dates = when(p), long = lasted(p);
  const about = p.about !== p.summary ? p.about : '';
  const shut = () => router.setParams({ edit: undefined, proof: undefined }), open = (part: Part, from?: string) => { setSaved(false); router.setParams({ edit: KEY[part] ?? '1', proof: from }); };
  const secret = !!company?.confidential;
  return (
    <Screen title={p.name} lede={p.summary || p.about || 'No description yet.'} action={<Row>{all}<BoostButton project={p} hidden={secret} /><Button icon="edit-2" onPress={() => open('Basics')}>Edit</Button></Row>}>
      {edit && <ProjectEditor key={edit} full={full} first={AT[edit]} proof={proof} canUpload={files.data?.on !== false} onCancel={shut} onDone={() => { setSaved(true); reload(); shut(); }} />}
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
          <Section icon="tool" title="Tools and technology" ask="What did you build it with? Languages, tools and the skills it took." add="Add tools" empty={p.tech.length === 0} onEdit={() => open('Links and tools')}>{p.tech.length > 0 && <Tools names={p.tech} />}</Section>
          <BoostEntry project={p} hidden={secret} />
          {!config.self && <WebsiteCard project={p as Project} hidden={secret} />}
          <Card><RemoveAsk what={p.name} note="No entry is deleted." onRemove={async () => { const said = await work.removeProject(p.id); if (!said) back(); return said; }} /></Card>
        </>}>
        <LinkButtons links={p.linkList} onAdd={() => open('Links and tools')} />
        <StoryCard project={p} entries={filed.count} hidden={secret} onSaved={() => { setSaved(true); reload(); }} onEdit={open} />
        {p.images.length > 0 && <Card pad={false} style={styles.clip}><Carousel images={p.images} name={p.name} /></Card>}
        {about !== '' && <Section icon="info" title="What it is" ask="" add="" empty={false} onEdit={() => open('Basics')}><T>{about}</T></Section>}
        <Section icon="alert-circle" title="Problem" ask="What was wrong, whose problem was it, and what did it cost them?" add="Add the problem" empty={!p.problem} onEdit={() => open('Problem')}>{p.problem !== '' && <T>{p.problem}</T>}</Section>
        <Section icon="list" title="Process" ask="What did you do, step by step? A resume uses these lines." add="Add the steps" empty={p.highlights.length === 0} onEdit={() => open('Process')}>{p.highlights.length > 0 && <Steps steps={p.highlights} />}</Section>
        <Section icon="star" title="Features" ask="What can it do for the people who use it?" add="Add features" empty={p.features.length === 0} onEdit={() => open('Features')}>{p.features.length > 0 && <FeatureList features={p.featureList} images={p.images} />}</Section>
        <Outcome project={p} figures={filed.figures} onEdit={(from) => open('Outcome', from)} />
        <Section icon="book-open" title="What I learned" ask="What would you tell someone starting the same thing?" add="Add what you learned" empty={!p.learned} onEdit={() => open('Outcome')}>{p.learned !== '' && <T>{p.learned}</T>}</Section>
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
  group: { gap: 5 },
});
