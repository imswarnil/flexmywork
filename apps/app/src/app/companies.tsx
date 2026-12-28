// Where you work and have worked. The list shows each company with its role, dates and projects;
// opening one (?company=<id>) shows its projects, the entries filed under them, and the switch that
// keeps its name out of everything outside your log. A signed-in person's are saved through the
// API; a guest changes the made-up ones, in memory.
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { DateField } from '@/components/date-field';
import { FormBar, RemoveAsk, formStyles } from '@/components/forms';
import { Icon } from '@/components/icon';
import { IntoProjects } from '@/components/companies/into-projects';
import { EntryRow } from '@/components/log';
import { IndustrySelect } from '@/components/industry';
import { CompanyMark, ProjectMark } from '@/components/marks';
import { Select } from '@/components/picker';
import { Button, Card, Check, Field, Label, More, Notice, Pill, Row, Screen, Split, Stat, T, Toggle, Warn } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { STATUS_NAME, publicName, years, type Company, type Project } from '@/data/live';
import { industryOf, presentIndustries } from '@/data/industries';
import { filedUnder, useWorkData } from '@/data/next';
import { host, when } from '@/data/project';
import { useStore } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';

const BLANK = { name: '', role: '', industry: '', place: '', start: '', end: '', website: '', confidential: false, alias: '' };
const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const ALIAS_SAYS = 'A confidential company is never named outside your log. On resumes, your website, in answers and through the Claude connector it is written as these words, and its projects as "a project at" these words.';

function CompanyForm({ company, onDone }: { company?: Company; onDone: (id?: string) => void }) {
  const { saveCompany, live } = useWorkData();
  const [f, setF] = useState(company ? { ...BLANK, ...company } : BLANK);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const set = (patch: Partial<typeof BLANK>) => setF({ ...f, ...patch });
  const save = async () => {
    if (!f.name.trim()) return setProblem('The company needs a name.');
    if (f.start && f.end && f.end < f.start) return setProblem('The end is before the start.');
    setSaving(true);
    const out = await saveCompany({ id: company?.id, name: f.name.trim(), role: f.role.trim(), industry: f.industry.trim(), place: f.place.trim(), website: f.website.trim(), start: f.start, end: f.end, confidential: f.confidential, alias: f.alias.trim() });
    setSaving(false);
    if (typeof out === 'string') setProblem(out); else onDone(out.id);
  };
  return (
    <Card>
      <Label>{company ? 'Change this company' : 'Add a company'}</Label>
      <View style={formStyles.grid}>
        <Field label="Company" value={f.name} onChangeText={(name) => set({ name })} maxLength={100} box={formStyles.half} autoFocus={!company} />
        <Field label="Your role there" value={f.role} onChangeText={(role) => set({ role })} maxLength={100} box={formStyles.half} placeholder="Like: Software Engineer" />
        <Field label="Website" value={f.website} onChangeText={(website) => set({ website })} maxLength={300} autoCapitalize="none" autoCorrect={false} inputMode="url" box={formStyles.whole} placeholder="Like: example.com" hint={live ? "We read its small icon once, so you know the company at a glance." : "Signed in, we read its small icon once."} />
        <View style={formStyles.third}><IndustrySelect value={f.industry} onChange={(industry) => set({ industry })} /></View>
        <Field label="Place" value={f.place} onChangeText={(place) => set({ place })} maxLength={80} box={formStyles.third} />
        <DateField mode="month" label="From" value={f.start} onChange={(start) => set({ start })} box={formStyles.third} />
        <DateField mode="month" label="To" value={f.end} onChange={(end) => set({ end })} box={formStyles.third} placeholder="Still there" emptyLabel="Still there" />
      </View>
      <Toggle icon="lock" on={f.confidential} onChange={(confidential) => set({ confidential })}>Confidential: never name this company outside my log</Toggle>
      {f.confidential && <Field label="What to call it instead" value={f.alias} onChangeText={(alias) => set({ alias })} maxLength={120} placeholder="Like: a global IT services firm" hint={ALIAS_SAYS} />}
      <FormBar onSave={save} onCancel={() => onDone()} saving={saving} problem={problem} saveLabel={company ? 'Save' : 'Add company'} note={!live ? <T size="xs" tone="soft">Guest mode: kept until the page is reloaded.</T> : undefined} />
    </Card>
  );
}

/** Where the company's picture comes from, and the two things to do about it. */
function IconRow({ company: c, onEdit }: { company: Company; onEdit: () => void }) {
  const { companyIcon } = useWorkData();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const act = async (remove: boolean) => { setBusy(true); setProblem(null); const out = await companyIcon(c.id, remove); setBusy(false); if (typeof out === 'string') setProblem(out); };
  return <>
    {c.website
      ? <Row><Pill icon="refresh-cw" onPress={busy ? undefined : () => act(false)}>{busy ? 'One moment' : c.icon ? 'Read the icon again' : 'Read its icon'}</Pill>{!!c.icon && !busy && <Pill icon="x" onPress={() => act(true)}>Remove the icon</Pill>}</Row>
      : <Row><Pill icon="globe" onPress={onEdit}>Add its website for an icon</Pill></Row>}
    {problem && <Warn>{problem}</Warn>}
  </>;
}

function ProjectRow({ project, entries, onOpen }: { project: Project; entries: number; onOpen: () => void }) {
  const theme = useTheme();
  return (
    <Pressable onPress={onOpen} accessibilityRole="link" accessibilityLabel={`Open the project ${project.name}`} style={({ hovered, focused }: { pressed: boolean; hovered?: boolean; focused?: boolean }) => [styles.project, { borderColor: hovered || focused ? theme.text : theme.line, backgroundColor: theme.background }]}>
      <ProjectMark project={project} size={30} />
      <View style={styles.flex}><T bold numberOfLines={1}>{project.name}</T><T size="xs" tone="soft" numberOfLines={1}>{[project.status ? STATUS_NAME[project.status] : '', when(project), n(entries, 'entry', 'entries')].filter(Boolean).join(' · ')}</T></View>
      <Icon name="chevron-right" size={15} tone="soft" />
    </Pressable>
  );
}

/** The switch that keeps a company's name inside the log, with what is written in its place. */
function ConfidentialCard({ company }: { company: Company }) {
  const { saveCompany } = useWorkData();
  const [alias, setAlias] = useState(company.alias);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const save = async (patch: Partial<Company>) => {
    setBusy(true); setProblem(null);
    const out = await saveCompany({ id: company.id, ...patch });
    setBusy(false);
    if (typeof out === 'string') setProblem(out);
    else if (patch.confidential !== undefined) track('company_confidential_changed', { on: patch.confidential });
  };
  return (
    <Card>
      <Row gap={6}><Icon name="lock" size={14} tone="soft" /><Label>Confidential</Label></Row>
      <Toggle on={company.confidential} onChange={(confidential) => { if (!busy) save({ confidential }); }}>Never name this company outside my log</Toggle>
      {company.confidential ? <>
        <T size="sm">Outside your log it is written as <T size="sm" bold>&quot;{publicName(company)}&quot;</T>.</T>
        <Row style={styles.aliasRow}>
          <Field label="What to call it instead" value={alias} onChangeText={setAlias} maxLength={120} placeholder="Like: a global IT services firm" box={styles.flex} />
          <Button quiet disabled={busy || alias.trim() === company.alias} onPress={() => save({ alias: alias.trim() })}>Save</Button>
        </Row>
        <T size="xs" tone="soft">{ALIAS_SAYS} With nothing here it is written as &quot;a confidential company&quot;. Entries filed under it are left out of your website.</T>
      </> : <T size="xs" tone="soft">Switch this on when you may not say where the work was done. You keep the real name here; everywhere else gets a description you choose.</T>}
      {problem && <Warn>{problem}</Warn>}
    </Card>
  );
}

function CompanyPage({ id }: { id: string }) {
  const router = useRouter();
  const work = useWorkData();
  const { entries } = useStore();
  const [editing, setEditing] = useState(false);
  useEffect(() => { track('company_opened'); }, [id]);
  const back = () => router.setParams({ company: undefined });
  const all = <Button quiet icon="arrow-left" onPress={back}>All companies</Button>;
  const c = work.companies.find((x) => x.id === id);
  if (work.loading) return <Screen title="Company" lede="One moment." action={all}><Notice loading shape="page">Loading the company.</Notice></Screen>;
  if (!c) return <Screen title="Company" lede="We could not open it." action={all}><Notice error={work.failed ?? 'That company is no longer here.'} onRetry={work.failed ? work.reload : undefined} /></Screen>;
  const projects = work.projects.filter((p) => p.companyId === c.id);
  const filed = entries.filter((e) => e.companyId === c.id || projects.some((p) => filedUnder([e], p).length > 0));
  return (
    <Screen title={c.name} lede={[c.role, years(c), c.place].filter(Boolean).join(' · ') || 'No role or dates yet.'} action={<Row>{all}<Button icon="edit-2" quiet={editing} onPress={() => setEditing(!editing)}>{editing ? 'Close' : 'Edit'}</Button></Row>}>
      <Split
        side={<>
          <Card>
            <Row gap={Spacing.three} style={styles.nowrap}><CompanyMark name={c.name} icon={c.icon} size={56} /><View style={styles.flex}><T size="lg" bold>{c.name}</T>{c.industry !== '' && <Row><Pill dot={Brand.teal}>{c.industry}</Pill></Row>}</View></Row>
            <View style={styles.fact}><Icon name="user" size={14} tone="soft" /><T size="sm" style={styles.flex}>{c.role || 'No role yet'}</T></View>
            <View style={styles.fact}><Icon name="calendar" size={14} tone="soft" /><T size="sm" style={styles.flex}>{years(c) || 'No dates yet'}</T></View>
            {c.place !== '' && <View style={styles.fact}><Icon name="map-pin" size={14} tone="soft" /><T size="sm" style={styles.flex}>{c.place}</T></View>}
            {!!c.website && <Pressable onPress={() => { Linking.openURL(c.website!).catch(() => {}); }} accessibilityRole="link" style={styles.fact}><Icon name="globe" size={14} tone="soft" /><T size="sm" numberOfLines={1} style={styles.flex}>{host(c.website)}</T><Icon name="arrow-up-right" size={13} tone="soft" /></Pressable>}
            <IconRow company={c} onEdit={() => setEditing(true)} />
          </Card>
          <ConfidentialCard key={`${c.id}${c.alias}`} company={c} />
          <Card>
            <RemoveAsk what={c.name} note={projects.length ? 'No entry is deleted. Its projects are kept as side projects.' : 'No entry is deleted.'} onRemove={async () => { const said = await work.removeCompany(c.id); if (!said) back(); return said; }} />
          </Card>
        </>}>
        {editing && <CompanyForm company={c} onDone={() => setEditing(false)} />}
        <Row gap={Spacing.three} style={styles.stats}>
          <Stat label="Projects" value={`${projects.length}`} />
          <Stat label="Entries on screen" value={`${filed.length}`} note="here and under its projects" />
        </Row>
        <IntoProjects companyId={c.id} />
        <Card>
          <Row style={styles.between}><Label>Projects</Label><Button quiet icon="plus" onPress={() => router.navigate({ pathname: '/projects', params: { add: '1', company: c.id } })}>Add a project here</Button></Row>
          {projects.length === 0 && <T size="sm" tone="soft">No projects here yet. Entries are filed under a project, so add the first one.</T>}
          <View style={styles.projects}>{projects.map((p) => <ProjectRow key={p.id} project={p} entries={filedUnder(entries, p).length} onOpen={() => router.navigate({ pathname: '/projects', params: { project: p.id } })} />)}</View>
        </Card>
        <Card>
          <Row style={styles.between}><Label>From your log</Label><T size="xs" tone="soft">{n(filed.length, 'entry', 'entries')}{filed.length > 8 ? ', the newest 8 shown' : ''}</T></Row>
          {filed.length === 0 && <T size="sm" tone="soft">No entries yet. Pick this company or one of its projects on an entry.</T>}
          <View>{filed.slice(0, 8).map((e, i, list) => <EntryRow key={e.id} entry={e} compact dated last={i === list.length - 1} />)}</View>
          {filed.length > 0 && <Pressable onPress={() => router.navigate('/log')} accessibilityRole="link"><More>Open the log</More></Pressable>}
        </Card>
      </Split>
    </Screen>
  );
}

export default function Companies() {
  const router = useRouter();
  const work = useWorkData();
  const { entries } = useStore();
  const { company } = useLocalSearchParams<{ company?: string }>();
  const [adding, setAdding] = useState(false), [field, setField] = useState('');
  if (company) return <CompanyPage key={company} id={company} />;
  const openOne = (id: string) => router.setParams({ company: id });
  const industries = presentIndustries(work.companies.map((c) => industryOf(c.industry)));
  return (
    <Screen title="Companies" lede="Set up where you work once. Projects belong to a company, and entries to a project." action={<Button icon={adding ? 'x' : 'plus'} quiet={adding} onPress={() => setAdding(!adding)}>{adding ? 'Close' : 'Add a company'}</Button>}>
      <Split
        side={<>
          <Card>
            <Label>Keeping work confidential</Label>
            <Check done>A private entry stays in your log and is left out of resumes, answers and your website</Check>
            <Check done>A confidential company is written as a description, not by name</Check>
            <Check done>Text that looks like a key or a password is refused</Check>
            <T size="xs" tone="soft">Write what you did and what changed. Leave out customer names, figures under agreement and anything from a private system.</T>
          </Card>
          <Card><Label>Removing a company</Label><T size="sm" tone="soft">No entry is deleted. The company&apos;s projects are kept and become side projects.</T></Card>
        </>}>
        {adding && <CompanyForm onDone={(id) => { setAdding(false); if (id) openOne(id); }} />}
        {industries.length > 1 && <View style={styles.filter}><Select value={field} none="Every industry" icon="globe" options={industries.map((i) => ({ id: i, label: i }))} onChange={setField} /></View>}
        {work.loading ? <Notice loading>Loading your companies.</Notice>
          : work.failed ? <Notice error={work.failed} onRetry={work.reload} />
          : work.companies.length === 0 ? (!adding && <Notice icon="briefcase" title="No companies yet." action={<Row><Button icon="plus" onPress={() => setAdding(true)}>Add your first company</Button><Button quiet icon="file-text" onPress={() => router.navigate('/import')}>Fill from a resume</Button></Row>}>Add where you work now. Past jobs can come from your resume.</Notice>)
          : work.companies.filter((c) => !field || industryOf(c.industry) === field).map((c) => {
            const mine = work.projects.filter((p) => p.companyId === c.id);
            return (
              <Card key={c.id}>
                <Row style={styles.between}>
                  <Pressable onPress={() => openOne(c.id)} accessibilityRole="link" accessibilityLabel={`Open ${c.name}`} style={styles.who}>
                    <CompanyMark name={c.name} icon={c.icon} size={44} />
                    <View style={styles.flex}><Row gap={6}><T size="lg" bold>{c.name}</T>{c.confidential && <Icon name="lock" size={14} tone="soft" />}</Row><T size="sm" tone="soft">{[c.role, years(c), c.place].filter(Boolean).join(' · ') || 'No role or dates yet'}</T></View>
                  </Pressable>
                  <Row>{c.industry !== '' && <Pill dot={Brand.teal}>{c.industry}</Pill>}<Button quiet iconAfter="arrow-right" label={`Open ${c.name}`} onPress={() => openOne(c.id)}>Open</Button></Row>
                </Row>
                {c.confidential && <T size="xs" tone="soft">Outside your log it is written as &quot;{publicName(c)}&quot;.</T>}
                <Label>{mine.length ? n(mine.length, 'project') : 'No project yet. What did you build, change or run there?'}</Label>
                <View style={styles.projects}>
                  {mine.map((p) => <ProjectRow key={p.id} project={p} entries={filedUnder(entries, p).length} onOpen={() => router.navigate({ pathname: '/projects', params: { project: p.id } })} />)}
                  <Pressable onPress={() => router.navigate({ pathname: '/projects', params: { add: '1', company: c.id } })} accessibilityRole="link" style={[styles.project, styles.add]}><Icon name="plus" size={14} tone="soft" /><T size="sm" tone="soft">Add a project</T></Pressable>
                </View>
              </Card>
            );
          })}
      </Split>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stats: { alignItems: 'stretch' },
  filter: { maxWidth: 260, alignSelf: 'stretch' },
  flex: { flex: 1, minWidth: 0, gap: 2 },
  between: { justifyContent: 'space-between', gap: Spacing.three, flexWrap: 'wrap' },
  nowrap: { flexWrap: 'nowrap' },
  who: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, flexShrink: 1, flexGrow: 1, flexBasis: 240 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: 3 },
  aliasRow: { flexWrap: 'nowrap', alignItems: 'flex-end' },
  projects: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  project: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderWidth: 1, borderRadius: 12, paddingVertical: Spacing.two, paddingHorizontal: Spacing.two + 4, flexGrow: 1, flexBasis: 220, maxWidth: 360 },
  add: { borderStyle: 'dashed', justifyContent: 'center', borderColor: '#a9a69c' },
});
