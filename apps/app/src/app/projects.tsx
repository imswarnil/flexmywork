// Projects: what you built, at a company or on your own. The list shows each one as a card with its
// cover picture, status, dates, role and technology. Opening one (?project=<id>) shows everything
// kept about it, its pictures and the log entries filed under it; ?edit=1 opens the form for all of
// it. A signed-in person's are saved through the API; a guest changes the made-up ones, in memory.
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { DateField } from '@/components/date-field';
import { Choice, FormBar, RemoveAsk, formStyles, listOf } from '@/components/forms';
import { GalleryEditor, type Picture } from '@/components/gallery';
import { Icon } from '@/components/icon';
import { EntryRow } from '@/components/log';
import { Drop, IconButton, MenuItem } from '@/components/popover';
import { SkillIcon } from '@/components/skill-icon';
import { Button, Card, Check, Done, Field, Label, More, Notice, Pill, Row, Screen, Segmented, Split, Stat, T, Warn } from '@/components/ui';
import { siteApi, type Site } from '@/components/website/site';
import { Brand, Spacing } from '@/constants/theme';
import { PROJECT_STATUS, STATUS_NAME, publicName, years, type Company, type Project, type ProjectLink, type ProjectStatus } from '@/data/live';
import { filedUnder, useNext, useWorkData, type ProjectFull } from '@/data/next';
import { shortDay } from '@/data/sample';
import { useStore } from '@/data/store';
import { lineOf, useLoad } from '@/data/use-load';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';

const FILTERS = ['All', 'Company projects', 'Side projects'] as const;
const STATUS_TONE: Record<ProjectStatus, string> = { idea: Brand.sun, building: Brand.orange, shipped: Brand.teal, paused: '#8b8f98' };
const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const day = (iso: string) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const open = (url: string) => { Linking.openURL(/^https?:\/\//i.test(url) ? url : `https://${url}`).catch(() => {}); };
const host = (url: string) => url.replace(/^https?:\/\//i, '').replace(/\/$/, '');

function StatusPill({ status }: { status: Project['status'] }) {
  return status ? <Pill dot={STATUS_TONE[status]}>{STATUS_NAME[status]}</Pill> : null;
}

/** The picture at the top of a card or a page, or a quiet block with an icon when there is none. */
function Cover({ url, tall, name }: { url?: string; tall?: boolean; name: string }) {
  const theme = useTheme();
  if (url) return <Image source={{ uri: url }} style={tall ? styles.coverTall : styles.cover} contentFit="cover" accessibilityLabel={`Cover picture of ${name}`} />;
  return <View style={[tall ? styles.coverTall : styles.cover, styles.noCover, { backgroundColor: theme.backgroundSelected }]} aria-hidden><Icon name="image" size={22} tone="soft" /></View>;
}

function ProjectCard({ project, company, entries, onOpen }: { project: Project; company?: Company; entries: number; onOpen: () => void }) {
  const theme = useTheme();
  const when = years(project);
  return (
    <Pressable onPress={onOpen} accessibilityRole="link" accessibilityLabel={`Open ${project.name}`} style={({ hovered, focused }: { pressed: boolean; hovered?: boolean; focused?: boolean }) => [styles.tile, styles.card, { backgroundColor: theme.backgroundElement, borderColor: hovered || focused ? theme.text : theme.line }]}>
      <Cover url={project.coverUrl} name={project.name} />
      <View style={styles.cardBody}>
        <Row style={styles.between}><StatusPill status={project.status} /><T size="xs" tone="soft">{n(entries, 'entry', 'entries')}</T></Row>
        <T size="lg" bold numberOfLines={2}>{project.name}</T>
        <T size="xs" tone="soft" numberOfLines={1}>{[project.role, when].filter(Boolean).join(' · ') || (company ? company.name : 'Side project')}</T>
        {(project.summary || project.about) !== '' && <T size="sm" tone="soft" numberOfLines={3}>{project.summary || project.about}</T>}
        {project.tech.length > 0 && <Row gap={6}>{project.tech.slice(0, 5).map((t) => <Pill key={t} lead={<SkillIcon name={t} size={12} />}>{t}</Pill>)}{project.tech.length > 5 && <T size="xs" tone="soft">and {project.tech.length - 5} more</T>}</Row>}
      </View>
    </Pressable>
  );
}

// ---- The form for everything about one project ----

type Draft = { name: string; companyId: string; role: string; status: ProjectStatus | ''; start: string; end: string; summary: string; about: string; highlights: string; outcome: string; teamSize: string; tech: string; links: ProjectLink[]; pictures: Picture[]; cover: string };
const draftOf = (p?: ProjectFull['project'], companyId = ''): Draft => ({
  name: p?.name ?? '', companyId: p?.companyId ?? companyId, role: p?.role ?? '', status: p?.status ?? '', start: p?.start ?? '', end: p?.end ?? '', summary: p?.summary ?? '', about: p?.about ?? '',
  highlights: (p?.highlights ?? []).join('\n'), outcome: p?.outcome ?? '', teamSize: p?.teamSize ? `${p.teamSize}` : '', tech: (p?.tech ?? []).join(', '), links: (p?.linkList ?? []).map((l) => ({ ...l })),
  pictures: (p?.images ?? []).map((i) => ({ fileId: i.fileId, caption: i.caption, url: i.url })), cover: p?.cover ?? '',
});

function ProjectEditor({ full, companyId, canUpload, onDone, onCancel }: { full?: ProjectFull; companyId?: string; canUpload: boolean; onDone: (id: string) => void; onCancel: () => void }) {
  const work = useWorkData();
  const [f, setF] = useState(() => draftOf(full?.project, companyId));
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const set = (patch: Partial<Draft>) => setF((now) => ({ ...now, ...patch }));
  const setLink = (i: number, patch: Partial<ProjectLink>) => set({ links: f.links.map((l, k) => (k === i ? { ...l, ...patch } : l)) });
  const company = work.companies.find((c) => c.id === f.companyId);
  const save = async () => {
    const team = f.teamSize.trim() === '' ? null : Number(f.teamSize);
    if (!f.name.trim()) return setProblem('The project needs a name.');
    if (team !== null && (!Number.isInteger(team) || team < 1 || team > 10000)) return setProblem('The team size is a whole number, 1 or more.');
    if (f.start && f.end && f.end < f.start) return setProblem('The end is before the start.');
    const links = f.links.map((l) => ({ label: l.label.trim(), url: l.url.trim() })).filter((l) => l.url);
    if (links.some((l) => /\s/.test(l.url))) return setProblem('A link cannot have a space in it.');
    setSaving(true); setProblem(null);
    const out = await work.saveProject({
      id: full?.project.id, name: f.name.trim(), companyId: f.companyId, role: f.role.trim(), status: f.status, start: f.start, end: f.end, summary: f.summary.trim(), about: f.about.trim(),
      highlights: f.highlights.split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 12), outcome: f.outcome.trim(), teamSize: team, tech: listOf(f.tech).slice(0, 20), links: links.slice(0, 8),
      images: f.pictures.map((p) => ({ fileId: p.fileId, caption: p.caption.trim() })), cover: f.cover,
    });
    setSaving(false);
    if (typeof out === 'string') return setProblem(out);
    track('project_pictures_changed', { pictures: f.pictures.length, with_cover: !!f.cover });
    onDone(out.id);
  };
  return (
    <Card>
      <Label>{full ? 'Change this project' : 'Add a project'}</Label>
      <View style={formStyles.grid}>
        <Field label="Name" value={f.name} onChangeText={(name) => set({ name })} maxLength={100} placeholder="Like: Faster reports" box={formStyles.half} autoFocus={!full} />
        <Field label="Your role on it" value={f.role} onChangeText={(role) => set({ role })} maxLength={100} placeholder="Like: Led the backend" box={formStyles.half} />
      </View>
      <Row gap={Spacing.three} style={styles.top}>
        <View style={styles.pick}>
          <T size="xs" tone="soft">Where it belongs</T>
          <Drop icon={company ? 'briefcase' : 'coffee'} hint="Where it belongs" width={280} label={company?.name ?? 'Side project'} menu={(close) => <>
            <MenuItem icon="coffee" selected={!f.companyId} note="Your own, not a company's" onPress={() => { set({ companyId: '' }); close(); }}>Side project</MenuItem>
            {work.companies.map((c) => <MenuItem key={c.id} icon={c.confidential ? 'lock' : 'briefcase'} selected={f.companyId === c.id} onPress={() => { set({ companyId: c.id }); close(); }}>{c.name}</MenuItem>)}
          </>} />
        </View>
        <Choice label="Status" none="Not said" options={PROJECT_STATUS} names={(s) => STATUS_NAME[s]} value={f.status} onChange={(status) => set({ status })} />
      </Row>
      <View style={formStyles.grid}>
        <DateField mode="month" label="Started" value={f.start} onChange={(start) => set({ start })} box={formStyles.third} />
        <DateField mode="month" label="Ended" value={f.end} onChange={(end) => set({ end })} box={formStyles.third} placeholder="Still going" emptyLabel="Still going" />
        <Field label="Team size" value={f.teamSize} onChangeText={(teamSize) => set({ teamSize: teamSize.replace(/[^0-9]/g, '') })} keyboardType="number-pad" maxLength={5} placeholder="People, you included" box={formStyles.third} />
        <Field label="In one line" value={f.summary} onChangeText={(summary) => set({ summary })} maxLength={300} placeholder="What it is, in a sentence" box={formStyles.whole} hint="Shown on the card and at the top of the project." />
        <Field label="What it is" tall value={f.about} onChangeText={(about) => set({ about })} maxLength={500} placeholder="A few plain sentences" box={formStyles.whole} />
        <Field label="Highlights, one per line (up to 12)" tall value={f.highlights} onChangeText={(highlights) => set({ highlights })} placeholder="What you built or changed" box={formStyles.half} />
        <Field label="What came of it" tall value={f.outcome} onChangeText={(outcome) => set({ outcome })} maxLength={1000} placeholder="What changed because of it. Only what you can stand behind." box={formStyles.half} />
        <Field label="Technology and skills, separated by commas" value={f.tech} onChangeText={(tech) => set({ tech })} box={formStyles.whole} hint="Each one is also added to your skills." />
      </View>
      <View style={styles.links}>
        <T size="xs" tone="soft">Links ({f.links.length} of 8)</T>
        {f.links.map((l, i) => (
          <Row key={i} style={styles.linkRow}>
            <Field accessibilityLabel={`Label of link ${i + 1}`} value={l.label} onChangeText={(label) => setLink(i, { label })} maxLength={40} placeholder="Label, like: Source" box={styles.linkLabel} />
            <Field accessibilityLabel={`Address of link ${i + 1}`} value={l.url} onChangeText={(url) => setLink(i, { url })} maxLength={300} autoCapitalize="none" placeholder="https://" box={styles.linkUrl} />
            <IconButton icon="trash-2" size={32} label={`Remove link ${i + 1}`} onPress={() => set({ links: f.links.filter((_, k) => k !== i) })} />
          </Row>
        ))}
        {f.links.length < 8 && <Row><Pill icon="plus" onPress={() => set({ links: [...f.links, { label: '', url: '' }] })}>Add a link</Pill></Row>}
      </View>
      <GalleryEditor pictures={f.pictures} cover={f.cover} canUpload={canUpload} onChange={(pictures, cover) => set({ pictures, cover })} />
      {company?.confidential && <T size="xs" tone="soft">{company.name} is confidential. Outside your log this project is written as &quot;a project at {publicName(company)}&quot;, and its pictures and links are never shown.</T>}
      <FormBar onSave={save} onCancel={onCancel} saving={saving} problem={problem} saveLabel={full ? 'Save' : 'Add project'} note={!work.live ? <T size="xs" tone="soft">Guest mode: kept until the page is reloaded.</T> : undefined} />
    </Card>
  );
}

// ---- "Add to my website" ----

function WebsiteCard({ project, hidden }: { project: Project; hidden: boolean }) {
  const work = useWorkData();
  const router = useRouter();
  const [site, setSite] = useState<Site | null>(null);
  const [guestOn, setGuestOn] = useState(true);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    if (!work.live) return;
    let gone = false;
    siteApi.load().then((a) => { if (!gone) setSite(a.site); }, (e) => { if (!gone) setProblem(lineOf(e)); });
    return () => { gone = true; };
  }, [work.live]);
  const pick = site?.sections.projects;
  const on = work.live ? !!pick && pick.show && (pick.items === 'all' || pick.items.includes(project.id)) : guestOn;
  const flip = async () => {
    if (!work.live) { setGuestOn(!on); track('project_added_to_website', { on: !on }); return; }
    if (!pick) return;
    const all = work.projects.map((p) => p.id);
    const now = pick.show ? (pick.items === 'all' ? all : pick.items) : [];
    const items = on ? now.filter((id) => id !== project.id) : [...now, project.id];
    setBusy(true); setProblem(null);
    try { setSite((await siteApi.save({ sections: { projects: { show: true, items } } })).site); track('project_added_to_website', { on: !on }); }
    catch (e) { setProblem(lineOf(e)); }
    setBusy(false);
  };
  return (
    <Card>
      <Row gap={6}><Icon name="globe" size={14} tone="soft" /><Label>Your website</Label></Row>
      {hidden ? <T size="sm" tone="soft">This project belongs to a confidential company. On your website it is only ever written as a project at that company, without its name, pictures or links.</T>
        : <T size="sm" tone="soft">{on ? 'This project is on your public page.' : 'This project is not on your public page.'}{work.live && site && !site.published ? ' The page itself is not published yet.' : ''}</T>}
      {problem && <Warn>{problem}</Warn>}
      <Row>
        <Button quiet={on} icon={on ? 'eye-off' : 'plus'} disabled={busy || (work.live && !site)} onPress={flip}>{on ? 'Take it off my website' : 'Add to my website'}</Button>
        <Button quiet icon="arrow-right" onPress={() => router.navigate('/website')}>Open Website</Button>
      </Row>
      {!work.live && <T size="xs" tone="soft">Guest mode: nothing is published.</T>}
    </Card>
  );
}

// ---- One project, in full ----

function ProjectPage({ id, editing }: { id: string; editing: boolean }) {
  const theme = useTheme();
  const router = useRouter();
  const next = useNext();
  const work = useWorkData();
  const { entries } = useStore();
  const { data: full, loading, error, reload } = useLoad(() => next.project(id), id);
  const files = useLoad(() => next.files('project-image'), 'project-image');
  const [shown, setShown] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => { track('project_opened'); }, [id]);
  const back = () => router.setParams({ project: undefined, edit: undefined });
  const all = <Button quiet icon="arrow-left" onPress={back}>All projects</Button>;
  if (loading && !full) return <Screen title="Project" lede="One moment." action={all}><Notice loading>Loading the project.</Notice></Screen>;
  if (!full) return <Screen title="Project" lede="We could not open it." action={all}><Notice error={error ?? 'That project is no longer here.'} onRetry={reload} /></Screen>;
  const p = full.project;
  const company = full.company;
  if (editing) return (
    <Screen title={p.name} lede="Everything kept about this project." action={all}>
      <ProjectEditor full={full} canUpload={files.data?.on !== false} onCancel={() => router.setParams({ edit: undefined })} onDone={() => { setSaved(true); reload(); router.setParams({ edit: undefined }); }} />
    </Screen>
  );
  // A guest's own entries are only on screen, so they are counted here; a signed-in person's come with the project.
  const mine = filedUnder(entries, p);
  const filed = work.live ? full.entries : { count: mine.length, firstDate: '', lastDate: '', latest: mine.slice(0, 5) };
  const span = work.live ? [day(filed.firstDate), day(filed.lastDate)].filter(Boolean) : mine.length ? [shortDay(Math.max(...mine.map((e) => e.daysAgo))), shortDay(Math.min(...mine.map((e) => e.daysAgo)))] : [];
  const big = p.images.find((i) => i.fileId === (shown ?? p.cover)) ?? p.images[0];
  const when = years(p);
  return (
    <Screen title={p.name} lede={p.summary || p.about || 'No description yet.'} action={<Row>{all}<Button icon="edit-2" onPress={() => router.setParams({ edit: '1' })}>Edit</Button></Row>}>
      {saved && <Done>Saved.</Done>}
      <Split
        side={<>
          <Card>
            <Label>About</Label>
            <Row><Pill dot={company ? Brand.teal : Brand.sun}>{company ? 'Company project' : 'Side project'}</Pill><StatusPill status={p.status} /></Row>
            {company && <Pressable onPress={() => router.navigate({ pathname: '/companies', params: { company: company.id } })} accessibilityRole="link" style={styles.fact}><Icon name={company.confidential ? 'lock' : 'briefcase'} size={14} tone="soft" /><T size="sm" bold style={styles.flex}>{company.name}</T><Icon name="chevron-right" size={14} tone="soft" /></Pressable>}
            {p.role !== '' && <View style={styles.fact}><Icon name="user" size={14} tone="soft" /><T size="sm" style={styles.flex}>{p.role}</T></View>}
            {when !== '' && <View style={styles.fact}><Icon name="calendar" size={14} tone="soft" /><T size="sm" style={styles.flex}>{when}</T></View>}
            {p.teamSize !== null && <View style={styles.fact}><Icon name="users" size={14} tone="soft" /><T size="sm" style={styles.flex}>{p.teamSize === 1 ? 'On your own' : `A team of ${p.teamSize}`}</T></View>}
            {company?.confidential && <T size="xs" tone="soft">{company.name} is confidential. Outside your log this is written as &quot;a project at {publicName(company)}&quot;.</T>}
          </Card>
          <Card>
            <Label>Technology and skills</Label>
            {p.tech.length ? <Row gap={6}>{p.tech.map((t) => <Pill key={t} lead={<SkillIcon name={t} size={12} />}>{t}</Pill>)}</Row> : <T size="sm" tone="soft">None listed yet.</T>}
          </Card>
          <Card>
            <Label>Links</Label>
            {p.linkList.length === 0 && <T size="sm" tone="soft">No links yet.</T>}
            {p.linkList.map((l) => <Pressable key={l.url} onPress={() => open(l.url)} accessibilityRole="link" accessibilityLabel={`Open ${l.label || host(l.url)}`} style={styles.fact}><Icon name="external-link" size={14} tone="soft" /><View style={styles.flex}><T size="sm" bold numberOfLines={1}>{l.label || host(l.url)}</T>{l.label !== '' && <T size="xs" tone="soft" numberOfLines={1}>{host(l.url)}</T>}</View></Pressable>)}
          </Card>
          <WebsiteCard project={p as Project} hidden={!!company?.confidential} />
          <Card>
            <RemoveAsk what={p.name} note="No entry is deleted." onRemove={async () => { const said = await work.removeProject(p.id); if (!said) back(); return said; }} />
          </Card>
        </>}>
        {p.images.length > 0 ? (
          <Card pad={false} style={styles.clip}>
            {big && <Image source={{ uri: big.url }} style={styles.coverTall} contentFit="cover" accessibilityLabel={big.caption || `Picture of ${p.name}`} />}
            {big?.caption ? <T size="sm" tone="soft" style={styles.caption}>{big.caption}</T> : null}
            {p.images.length > 1 && (
              <Row style={styles.thumbs} accessibilityRole="tablist">
                {p.images.map((i, k) => (
                  <Pressable key={i.fileId} onPress={() => setShown(i.fileId)} accessibilityRole="tab" accessibilityState={{ selected: i.fileId === big?.fileId }} accessibilityLabel={i.caption || `Picture ${k + 1}`} style={[styles.thumb, { borderColor: i.fileId === big?.fileId ? theme.text : theme.line }]}>
                    <Image source={{ uri: i.url }} style={styles.thumbImg} contentFit="cover" />
                  </Pressable>
                ))}
              </Row>
            )}
          </Card>
        ) : (
          <Notice icon="image" title="No pictures yet." action={<Button quiet icon="image" onPress={() => router.setParams({ edit: '1' })}>Add pictures</Button>}>A screenshot or a diagram says a lot. Add up to 12, each with a caption, and choose one as the cover.</Notice>
        )}
        <Row gap={Spacing.three} style={styles.stats}>
          <Stat label="Log entries" value={`${filed.count}`} note={span.length ? (span[0] === span[1] || span.length === 1 ? span[0] : `${span[0]} to ${span[1]}`) : 'none yet'} />
          <Stat label="Highlights" value={`${p.highlights.length}`} />
        </Row>
        {p.about !== '' && p.about !== p.summary && <Card><Label>What it is</Label><T>{p.about}</T></Card>}
        <Card><Label>Highlights</Label>{p.highlights.map((h) => <Check key={h} done>{h}</Check>)}{p.highlights.length === 0 && <T size="sm" tone="soft">Nothing listed yet. Add what you built or changed, one line each.</T>}</Card>
        {p.outcome !== '' && <Card><Label>What came of it</Label><T>{p.outcome}</T></Card>}
        <Card>
          <Row style={styles.between}><Label>From your log</Label><T size="xs" tone="soft">{n(filed.count, 'entry', 'entries')}{filed.count > filed.latest.length ? `, the newest ${filed.latest.length} shown` : ''}</T></Row>
          {filed.latest.length === 0 && <T size="sm" tone="soft">No entries yet. Pick this project when you write one, and it shows up here.</T>}
          <View>{filed.latest.map((e, i) => <EntryRow key={e.id} entry={e} compact dated last={i === filed.latest.length - 1} />)}</View>
          {filed.count > 0 && <Pressable onPress={() => router.navigate('/log')} accessibilityRole="link"><More>Open the log</More></Pressable>}
        </Card>
      </Split>
    </Screen>
  );
}

// ---- The list ----

export default function Projects() {
  const router = useRouter();
  const next = useNext();
  const work = useWorkData();
  const { entries } = useStore();
  const { project, edit, add, company: forCompany } = useLocalSearchParams<{ project?: string; edit?: string; add?: string; company?: string }>();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All');
  const files = useLoad(() => next.files('project-image'), 'list');
  const lede = 'What you built, with what, and the entries that prove it. Company projects and your own.';
  if (project) return <ProjectPage key={project} id={project} editing={edit === '1'} />;
  const adding = add === '1';
  const openOne = (id?: string) => router.setParams({ project: id, add: undefined, company: undefined });
  const shown = work.projects.filter((p) => filter === 'All' || (filter === 'Side projects') === !p.companyId);
  const groups = [
    ...work.companies.map((c) => ({ key: c.id, company: c as Company | undefined, list: shown.filter((p) => p.companyId === c.id) })),
    { key: 'side', company: undefined, list: shown.filter((p) => !work.companies.some((c) => c.id === p.companyId)) },
  ].filter((g) => g.list.length > 0);
  return (
    <Screen title="Projects" lede={lede} action={<Button icon={adding ? 'x' : 'plus'} quiet={adding} onPress={() => router.setParams({ add: adding ? undefined : '1', company: undefined })}>{adding ? 'Close' : 'Add a project'}</Button>}>
      {adding && <ProjectEditor key={forCompany ?? 'new'} companyId={forCompany} canUpload={files.data?.on !== false} onCancel={() => router.setParams({ add: undefined, company: undefined })} onDone={(id) => openOne(id)} />}
      {work.loading ? <Notice loading>Loading your projects.</Notice>
        : work.failed ? <Notice error={work.failed} onRetry={work.reload} />
        : work.projects.length === 0 ? (!adding && <Notice icon="layers" title="No projects yet." action={<Button icon="plus" onPress={() => router.setParams({ add: '1' })}>Add your first project</Button>}>A project can belong to a company or be your own. Give it a picture, your role and what came of it, and file your entries under it.</Notice>)
        : <>
          <Row style={styles.between}>
            <Segmented options={FILTERS} value={filter} onChange={setFilter} />
            <T size="sm" tone="soft">{n(shown.length, 'project')}</T>
          </Row>
          {shown.length === 0 && <Notice icon="inbox" title="None of that kind yet." action={<Button quiet onPress={() => setFilter('All')}>Show every project</Button>} />}
          {groups.map((g) => (
            <View key={g.key} style={styles.group}>
              <Row gap={6}>
                <Icon name={g.company ? (g.company.confidential ? 'lock' : 'briefcase') : 'coffee'} size={14} tone="soft" />
                {g.company ? <Pressable onPress={() => router.navigate({ pathname: '/companies', params: { company: g.company!.id } })} accessibilityRole="link"><T bold>{g.company.name}</T></Pressable> : <T bold>Side projects</T>}
                <T size="xs" tone="soft">{g.company ? [g.company.role, years(g.company)].filter(Boolean).join(' · ') : 'Your own, outside any company'}</T>
              </Row>
              <View style={styles.grid}>{g.list.map((p) => <ProjectCard key={p.id} project={p} company={g.company} entries={filedUnder(entries, p).length} onOpen={() => openOne(p.id)} />)}</View>
            </View>
          ))}
        </>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  between: { justifyContent: 'space-between', gap: Spacing.three },
  top: { alignItems: 'flex-start' },
  pick: { gap: 4, alignItems: 'flex-start' },
  group: { gap: Spacing.two + 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  tile: { flexGrow: 1, flexBasis: 280, maxWidth: 400 },
  card: { borderWidth: 1, borderRadius: 18, overflow: 'hidden' },
  cardBody: { padding: Spacing.three, gap: Spacing.two },
  cover: { width: '100%', height: 132 },
  coverTall: { width: '100%', aspectRatio: 16 / 9, maxHeight: 420 },
  noCover: { alignItems: 'center', justifyContent: 'center' },
  clip: { overflow: 'hidden' },
  stats: { alignItems: 'stretch' },
  caption: { paddingHorizontal: Spacing.three, paddingTop: Spacing.two + 2, paddingBottom: Spacing.one },
  thumbs: { padding: Spacing.two + 2, gap: Spacing.two },
  thumb: { width: 72, height: 50, borderRadius: 9, borderWidth: 2, overflow: 'hidden' },
  thumbImg: { width: '100%', height: '100%' },
  fact: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: 3 },
  links: { gap: Spacing.two },
  linkRow: { alignItems: 'center' },
  linkLabel: { flexBasis: 150, flexGrow: 1 },
  linkUrl: { flexBasis: 200, flexGrow: 4, minWidth: 0 },
});
