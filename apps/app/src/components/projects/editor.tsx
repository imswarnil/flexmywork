// The form for everything about one project, in a window over the page: a place for each part of its story. Only the name is
// needed; the rest can wait, and Save is there on every part. Closing it with something unsaved asks first.
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { DateField } from '@/components/date-field';
import { Choice, formStyles } from '@/components/forms';
import type { IconName } from '@/components/icon';
import { GalleryEditor, type Picture } from '@/components/gallery';
import { companyOptions } from '@/components/marks';
import { IndustrySelect } from '@/components/industry';
import { Select } from '@/components/picker';
import { Sheet } from '@/components/popover';
import { Button, Field, Pill, Row, T, Warn } from '@/components/ui';
import { Improve } from '@/components/writer/improve';
import { Spacing } from '@/constants/theme';
import { PROJECT_KIND, PROJECT_STATUS, STATUS_NAME, publicName, type Feature, type ProjectKind, type ProjectLink, type ProjectResult, type ProjectStatus } from '@/data/live';
import { useWorkData, type ProjectFull } from '@/data/next';
import { KIND_NAME, lasted } from '@/data/project';
import { useStore } from '@/data/store';
import { useWork } from '@/data/work';
import { track } from '@/lib/analytics';

import { FeaturesField } from './features';
import { IconField, LinesField, SkillsField } from './fields';
import { LinkEditor, MAX_LINKS } from './links';
import { MAX_RESULTS, ResultsEditor, blankResult, readyResults } from './results';

export const PARTS = ['Basics', 'Problem', 'Process', 'Features', 'Outcome', 'Links and tools', 'Pictures'] as const;
export type Part = (typeof PARTS)[number];
const ICON: Record<Part, IconName> = { Basics: 'info', Problem: 'alert-circle', Process: 'list', Features: 'star', Outcome: 'trending-up', 'Links and tools': 'link', Pictures: 'image' };

type Draft = {
  name: string; summary: string; kind: ProjectKind | ''; companyId: string; status: ProjectStatus | ''; start: string; end: string; role: string; teamSize: string;
  about: string; problem: string; did: string[]; outcome: string; learned: string;
  results: ProjectResult[]; industry: string;
  features: Feature[]; tech: string[]; links: ProjectLink[]; pictures: Picture[]; cover: string; icon: string; iconImage: string;
};
const draftOf = (p?: ProjectFull['project'], companyId = '', proof = ''): Draft => ({
  name: p?.name ?? '', summary: p?.summary ?? '', kind: p?.kind ?? '', companyId: p?.companyId ?? companyId, status: p?.status ?? '', start: p?.start ?? '', end: p?.end ?? '', role: p?.role ?? '', teamSize: p?.teamSize ? `${p.teamSize}` : '',
  about: p && p.about !== p.summary ? p.about : '', problem: p?.problem ?? '', did: p?.highlights ?? [], outcome: p?.outcome ?? '', learned: p?.learned ?? '',
  results: [...(p?.results ?? []), ...(proof && (p?.results.length ?? 0) < MAX_RESULTS ? [blankResult(proof)] : [])], industry: p?.industry ?? '',
  features: p?.featureList ?? [], tech: p?.tech ?? [], links: (p?.linkList ?? []).map((l) => ({ ...l })), pictures: (p?.images ?? []).map((i) => ({ fileId: i.fileId, caption: i.caption, url: i.url })), cover: p?.cover ?? '', icon: p?.icon ?? '', iconImage: p?.iconImage ?? '',
});
const tidy = (lines: string[]) => lines.map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);

export function ProjectEditor({ full, companyId, canUpload, proof, first = 'Basics', onDone, onCancel }: { full?: ProjectFull; companyId?: string; canUpload: boolean; /** An entry to start a new result from. */ proof?: string; /** The part to open at. */ first?: Part; onDone: (id: string) => void; onCancel: () => void }) {
  const work = useWorkData(), mine = useWork(), { entries } = useStore();
  const [f, setF] = useState(() => draftOf(full?.project, companyId, proof));
  const [part, setPart] = useState<Part>(first);
  const [start] = useState(() => JSON.stringify(f)), [asking, setAsking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const set = (patch: Partial<Draft>) => setF((now) => ({ ...now, ...patch }));
  const company = work.companies.find((c) => c.id === f.companyId);
  const long = lasted(f);
  const place = { projectId: full?.project.id, companyId: f.companyId || undefined };   // whether its words may be sent for a suggestion is decided by these
  const no = (at: Part, why: string) => { setPart(at); setProblem(why); };
  const save = async () => {
    const team = f.teamSize.trim() === '' ? null : Number(f.teamSize);
    if (!f.name.trim()) return no('Basics', 'The project needs a name.');
    if (team !== null && (!Number.isInteger(team) || team < 1 || team > 10000)) return no('Basics', 'The team size is a whole number, 1 or more.');
    const end = f.status === 'building' ? '' : f.end;
    if (f.start && end && end < f.start) return no('Basics', 'The end is before the start.');
    const links = f.links.map((l) => ({ label: l.label.trim(), url: l.url.trim() })).filter((l) => l.url);
    if (links.some((l) => /\s/.test(l.url))) return no('Links and tools', 'A link cannot have a space in it.');
    const did = tidy(f.did), features = f.features.map((x) => ({ ...x, text: x.text.replace(/\s+/g, ' ').trim() })).filter((x) => x.text), results = readyResults(f.results);
    if (typeof results === 'string') return no('Outcome', results);
    if (did.some((l) => l.length > 300)) return no('Process', 'One line of what you did is too long. Keep each under 300 characters.');
    if (features.some((l) => l.text.length > 200)) return no('Features', 'One feature is too long. Keep each under 200 characters.');
    setSaving(true); setProblem(null);
    const out = await work.saveProject({
      id: full?.project.id, name: f.name.trim(), summary: f.summary.trim(), kind: f.kind, companyId: f.companyId, status: f.status, start: f.start, end, role: f.role.trim(), teamSize: team,
      about: f.about.trim(), problem: f.problem.trim(), highlights: did.slice(0, 12), outcome: f.outcome.trim(), learned: f.learned.trim(),
      results, industry: f.industry, features: features.slice(0, 12).map((x) => ({ ...x, fileId: f.pictures.some((p) => p.fileId === x.fileId) ? x.fileId : '' })), tech: f.tech.slice(0, 20), links: links.slice(0, MAX_LINKS),
      images: f.pictures.map((p) => ({ fileId: p.fileId, caption: p.caption.trim() })), cover: f.cover, icon: f.icon, iconImage: f.pictures.some((p) => p.fileId === f.iconImage) ? f.iconImage : '',
    });
    setSaving(false);
    if (typeof out === 'string') return setProblem(out);
    if (work.live && f.tech.some((k) => !mine.skills.some((x) => x.name.toLowerCase() === k.toLowerCase()))) mine.reload();   // a new one is in the skills list now
    track('project_pictures_changed', { pictures: f.pictures.length, with_cover: !!f.cover });
    onDone(out.id);
  };
  const next = PARTS[PARTS.indexOf(part) + 1];
  const leave = () => (JSON.stringify(f) === start || saving ? onCancel() : setAsking(true));
  const there: Record<Part, boolean> = { Basics: !!f.name.trim(), Problem: !!f.problem.trim(), Process: tidy(f.did).length > 0, Features: f.features.some((x) => x.text.trim()), Outcome: !!f.outcome.trim() || f.results.length > 0, 'Links and tools': f.tech.length > 0 || f.links.some((l) => l.url.trim()), Pictures: f.pictures.length > 0 };
  /** One longer text with its question, and "Improve" at the top right. */
  const words = (key: 'about' | 'problem' | 'outcome' | 'learned', label: string, placeholder: string, max: number, hint?: string): ReactNode => (
    <View style={styles.words}>
      <Field label={label} tall value={f[key]} onChangeText={(v) => set({ [key]: v })} maxLength={max} placeholder={placeholder} hint={hint}
        tools={<Improve task="project" text={f[key]} body={{ ...place, field: key }} onUse={(v) => set({ [key]: v.slice(0, max) })} />} />
    </View>
  );
  const foot = (
    <View style={styles.foot}>
      {problem && <Warn>{problem}</Warn>}
      {asking ? <Row><T bold>Close without saving?</T><Button danger onPress={onCancel}>Close it</Button><Button quiet onPress={() => setAsking(false)}>Keep writing</Button></Row>
        : <Row><Button onPress={save} disabled={saving}>{saving ? 'Saving.' : full ? 'Save' : 'Add project'}</Button><Button quiet disabled={saving} onPress={leave}>Cancel</Button>{next && <Button quiet iconAfter="arrow-right" onPress={() => setPart(next)}>{next}</Button>}{!work.live && <T size="xs" tone="soft">Guest mode: kept until the page is reloaded.</T>}</Row>}
    </View>
  );
  return (
    <Sheet open onClose={leave} title={full ? full.project.name : 'Add a project'} icon="layers" width={960} foot={foot}>
      <View style={styles.stack}>
      <View accessibilityRole="tablist" style={styles.tabs}>{PARTS.map((p) => <Pill key={p} icon={there[p] ? 'check' : ICON[p]} selected={p === part} onPress={() => setPart(p)}>{p}</Pill>)}</View>
      {part === 'Basics' && (
        <View style={formStyles.grid}>
          <Field label="Name" value={f.name} onChangeText={(name) => set({ name })} maxLength={100} placeholder="Like: Faster reports" box={formStyles.third} autoFocus={!full} />
          <Field label="In one line" value={f.summary} onChangeText={(summary) => set({ summary })} maxLength={300} placeholder="What it is, in a sentence" box={styles.line} />
          <View style={formStyles.whole}>{words('about', 'What it is', 'A few plain sentences', 500)}</View>
          <View style={styles.pills}><Choice label="Kind" options={PROJECT_KIND} names={(k) => KIND_NAME[k]} value={f.kind || (f.companyId ? 'work' : '')} onChange={(kind) => set({ kind })} /></View>
          <View style={styles.pills}><Choice label="Status" none="Not said" options={PROJECT_STATUS} names={(s) => STATUS_NAME[s]} value={f.status} onChange={(status) => set({ status })} /></View>
          <View style={formStyles.half}><Select label="Company" icon="briefcase" none="No company, your own" value={f.companyId} options={companyOptions(work.companies)} onChange={(companyId) => set({ companyId })} /></View>
          <Field label="Your role on it" value={f.role} onChangeText={(role) => set({ role })} maxLength={100} placeholder="Like: Led the backend" box={formStyles.half} />
          <View style={formStyles.half}><IndustrySelect value={f.industry} onChange={(industry) => set({ industry })} none={company?.industry ? `${company.industry}, like ${company.name}` : 'Not said'} /></View>
          <DateField mode="month" label="Started" value={f.start} onChange={(start) => set({ start })} box={formStyles.third} />
          {f.status !== 'building' && <DateField mode="month" label="Ended" value={f.end} onChange={(end) => set({ end })} box={formStyles.third} placeholder={f.status === 'shipped' ? 'Pick a month' : 'Still going'} emptyLabel={f.status === 'shipped' ? 'Clear' : 'Still going'} />}
          <Field label="Team size" value={f.teamSize} onChangeText={(teamSize) => set({ teamSize: teamSize.replace(/[^0-9]/g, '') })} keyboardType="number-pad" maxLength={5} placeholder="You included" box={formStyles.third} />
          {long !== '' && <T size="sm" tone="soft" style={formStyles.whole}>That is {long}{f.end ? '' : ' so far'}.</T>}
        </View>
      )}
      {part === 'Problem' && words('problem', 'What was wrong, and for whom?', 'Whose problem it was, and what it cost them', 1000, 'Write it as it was before you started.')}
      {part === 'Process' && <LinesField label="What you did, step by step" lines={f.did} onChange={(did) => set({ did })} max={12} maxLength={300} placeholder="Like: Wrote the plan and moved the first table" hint="Enter starts a new step. A resume uses these lines." />}
      {part === 'Features' && <FeaturesField features={f.features} pictures={f.pictures} onChange={(features) => set({ features })} onPictures={() => setPart('Pictures')} />}
      {part === 'Outcome' && <>
        {words('outcome', 'What is better now?', 'What changed for the people who had the problem', 1000)}
        <ResultsEditor results={f.results} entries={entries} onChange={(results) => set({ results })} />
        {words('learned', 'What you learned', 'What you would tell someone starting the same thing', 1000)}
      </>}
      {part === 'Links and tools' && <>
        <LinkEditor links={f.links} onChange={(links) => set({ links })} />
        <SkillsField value={f.tech} onChange={(tech) => set({ tech })} />
      </>}
      {part === 'Pictures' && <>
        <GalleryEditor pictures={f.pictures} cover={f.cover} canUpload={canUpload} onChange={(pictures, cover) => set({ pictures, cover })} />
        <IconField project={{ name: f.name, summary: f.summary, tech: f.tech, kind: f.kind, companyId: f.companyId || undefined, icon: f.icon, iconImage: f.iconImage, iconUrl: f.pictures.find((p) => p.fileId === f.iconImage)?.url }} pictures={f.pictures} onChange={set} />
      </>}
      {company?.confidential && <T size="sm" tone="soft">{company.name} is confidential. Outside your log this project is written as &quot;a project at {publicName(company)}&quot;, and its pictures and links are never shown.</T>}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  stack: { gap: Spacing.three + 4, padding: Spacing.three + 4 },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  words: { gap: Spacing.two },
  pills: { flexGrow: 1, flexShrink: 1, flexBasis: 330 },
  line: { flexGrow: 3, flexBasis: 300 },
  foot: { gap: Spacing.two },
});
