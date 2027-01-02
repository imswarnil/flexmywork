// Projects: what you built, at a company or on your own: an overview with what is worth telling next, all of them as cards, and ideas for
// the next one from your work, a dream company or another role. Opening one (?project=<id>) tells it in full; ?edit= opens the
// form at one of its parts. A signed-in person's are saved through the API; a guest changes the made-up
// ones, in memory. The pieces are in components/projects.
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { companyOptions } from '@/components/marks';
import { Select } from '@/components/picker';
import { ProjectCard } from '@/components/projects/card';
import { ProjectEditor } from '@/components/projects/editor';
import { PromotedCard } from '@/components/boost/promoted';
import { Overview } from '@/components/projects/overview';
import { IntoProjects } from '@/components/companies/into-projects';
import { ProjectPage } from '@/components/projects/page';
import { Suggest } from '@/components/projects/suggest';
import { Button, Notice, Row, Screen, Segmented, T, useView } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { presentIndustries, projectIndustry } from '@/data/industries';
import { PROJECT_KIND, PROJECT_STATUS, STATUS_NAME, type Project } from '@/data/live';
import { filedUnder, useNext, useWorkData } from '@/data/next';
import { KIND_NAME, kindOf } from '@/data/project';
import { useStore } from '@/data/store';
import { useLoad } from '@/data/use-load';

const NONE = 'none';   // projects under no company
const VIEWS = ['Overview', 'All projects', 'Ideas'] as const;

export default function Projects() {
  const router = useRouter();
  const next = useNext();
  const work = useWorkData();
  const { entries } = useStore();
  const { project, edit, proof, add, company: forCompany } = useLocalSearchParams<{ project?: string; edit?: string; proof?: string; add?: string; company?: string }>();
  const [kind, setKind] = useState(''), [status, setStatus] = useState(''), [at, setAt] = useState(''), [field, setField] = useState('');
  const [view, setView] = useView(VIEWS);
  const files = useLoad(() => next.files('project-image'), 'list');
  if (project) return <ProjectPage key={project} id={project} edit={edit} proof={proof} />;
  const adding = add === '1';
  const openOne = (id?: string) => router.setParams({ project: id, add: undefined, company: undefined });
  const company = (id?: string) => work.companies.find((c) => c.id === id);
  const industryOfProject = (p: Project) => projectIndustry(p, company(p.companyId)), industries = presentIndustries(work.projects.map(industryOfProject));
  const shown = work.projects.filter((p) => (!kind || kindOf(p) === kind) && (!status || p.status === status) && (!at || (at === NONE ? !company(p.companyId) : p.companyId === at)) && (!field || industryOfProject(p) === field));
  // What is going on now first, then the newest.
  const rank = (p: (typeof shown)[number]) => `${p.status === 'building' ? '1' : '0'}${p.end || (p.status === 'building' ? '9999' : p.start)}`;
  const list = [...shown].sort((a, b) => rank(b).localeCompare(rank(a)) || a.name.localeCompare(b.name));
  const kinds = PROJECT_KIND.filter((k) => work.projects.some((p) => kindOf(p) === k)), statuses = PROJECT_STATUS.filter((s) => work.projects.some((p) => p.status === s));
  const clear = () => { setKind(''); setStatus(''); setAt(''); setField(''); };
  const started = (id: string) => router.setParams({ project: id, view: 'plan', add: undefined, company: undefined });
  const cards = (some: Project[]) => <View style={styles.grid}>{some.map((p) => <ProjectCard key={p.id} project={p} company={company(p.companyId)} entries={filedUnder(entries, p).length} onOpen={() => openOne(p.id)} />)}</View>;
  return (
    <Screen title="Projects" lede="What you built, why, and what came of it. Work and your own." action={<Button icon={adding ? 'x' : 'plus'} quiet={adding} onPress={() => router.setParams({ add: adding ? undefined : '1', company: undefined })}>{adding ? 'Close' : 'Add a project'}</Button>}>
      {adding && <ProjectEditor key={forCompany ?? 'new'} companyId={forCompany} canUpload={files.data?.on !== false} onCancel={() => router.setParams({ add: undefined, company: undefined })} onDone={(id) => openOne(id)} />}
      {!adding && <Segmented options={VIEWS} value={view} onChange={setView} />}
      {view === 'Ideas' ? !adding && <Suggest onStarted={started} onCompany={() => router.navigate({ pathname: '/dream', params: { add: '1' } })} />
        : work.loading ? <Notice loading shape="cards">Loading your projects.</Notice>
        : work.failed ? <Notice error={work.failed} onRetry={work.reload} />
        : work.projects.length === 0 ? (!adding && <>
          <Notice icon="layers" title="No projects yet." action={<Row><Button icon="plus" onPress={() => router.setParams({ add: '1' })}>Add your first project</Button><Button quiet icon="zap" onPress={() => setView('Ideas')}>Ideas for one</Button></Row>}>At work, on the side, for study or for a client. Start with a name and tell the rest when you like.</Notice>
          <IntoProjects />
        </>)
        : view === 'Overview' ? !adding && <Overview projects={work.projects} entries={entries} cards={cards} onOpen={(id, part) => router.setParams({ project: id, edit: part })} onAll={() => setView('All projects')} onIdeas={() => setView('Ideas')} />
        : <>
          <Row style={styles.filters}>
            <View style={styles.filter}><Select value={kind} none="Every kind" icon="layers" options={kinds.map((k) => ({ id: k, label: KIND_NAME[k] }))} onChange={setKind} /></View>
            <View style={styles.filter}><Select value={status} none="Any status" icon="activity" options={statuses.map((s) => ({ id: s, label: STATUS_NAME[s] }))} onChange={setStatus} /></View>
            <View style={styles.filter}><Select value={at} none="Every company" icon="briefcase" options={[...companyOptions(work.companies), { id: NONE, label: 'No company' }]} onChange={setAt} /></View>
            {industries.length > 1 && <View style={styles.filter}><Select value={field} none="Every industry" icon="globe" options={industries.map((i) => ({ id: i, label: i }))} onChange={setField} /></View>}
            <T size="sm" tone="soft" style={styles.count}>{list.length} {list.length === 1 ? 'project' : 'projects'}</T>
          </Row>
          {list.length === 0 && <Notice icon="filter" title="Nothing matches that." action={<Button quiet onPress={clear}>Show every project</Button>} />}
          {cards(list)}
        </>}
      {!adding && !work.loading && <PromotedCard />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  filters: { gap: Spacing.two },
  filter: { flexGrow: 1, flexBasis: 150, maxWidth: 220 },
  count: { marginLeft: 'auto' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
});
