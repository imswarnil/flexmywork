// The form for everything about one project, in four short parts. Only the name is needed; the rest can
// wait, and Save is there on every part.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { DateField } from '@/components/date-field';
import { Choice, FormBar, formStyles } from '@/components/forms';
import { GalleryEditor, type Picture } from '@/components/gallery';
import { companyOptions } from '@/components/marks';
import { IndustrySelect } from '@/components/industry';
import { Select } from '@/components/picker';
import { Button, Card, Field, Label, Row, Segmented, T } from '@/components/ui';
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
import { MAX_RESULTS, ProblemFields, ResultsEditor, blankResult, readyResults } from './results';

export const PARTS = ['Basics', 'Problem and result', 'Story', 'What it has', 'Pictures and icon'] as const;
export type Part = (typeof PARTS)[number];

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
    if (links.some((l) => /\s/.test(l.url))) return no('What it has', 'A link cannot have a space in it.');
    const did = tidy(f.did), features = f.features.map((x) => ({ ...x, text: x.text.replace(/\s+/g, ' ').trim() })).filter((x) => x.text), results = readyResults(f.results);
    if (typeof results === 'string') return no('Problem and result', results);
    if (did.some((l) => l.length > 300)) return no('Story', 'One line of what you did is too long. Keep each under 300 characters.');
    if (features.some((l) => l.text.length > 200)) return no('What it has', 'One feature is too long. Keep each under 200 characters.');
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
  return (
    <Card style={styles.card}>
      <Row style={styles.head}><Label>{full ? 'Change this project' : 'Add a project'}</Label><T size="xs" tone="soft">Only the name is needed</T></Row>
      <Segmented options={PARTS} value={part} onChange={setPart} />
      {part === 'Basics' && (
        <View style={formStyles.grid}>
          <Field label="Name" value={f.name} onChangeText={(name) => set({ name })} maxLength={100} placeholder="Like: Faster reports" box={formStyles.whole} autoFocus={!full} />
          <Field label="In one line" value={f.summary} onChangeText={(summary) => set({ summary })} maxLength={300} placeholder="What it is, in a sentence" box={formStyles.whole} />
          <View style={formStyles.whole}><Choice label="Kind" options={PROJECT_KIND} names={(k) => KIND_NAME[k]} value={f.kind || (f.companyId ? 'work' : '')} onChange={(kind) => set({ kind })} /></View>
          <View style={formStyles.half}><Select label="Company" icon="briefcase" none="No company, your own" value={f.companyId} options={companyOptions(work.companies)} onChange={(companyId) => set({ companyId })} /></View>
          <Field label="Your role on it" value={f.role} onChangeText={(role) => set({ role })} maxLength={100} placeholder="Like: Led the backend" box={formStyles.half} />
          <View style={formStyles.half}><IndustrySelect value={f.industry} onChange={(industry) => set({ industry })} none={company?.industry ? `${company.industry}, like ${company.name}` : 'Not said'} /></View>
          <View style={formStyles.whole}><Choice label="Status" none="Not said" options={PROJECT_STATUS} names={(s) => STATUS_NAME[s]} value={f.status} onChange={(status) => set({ status })} /></View>
          <DateField mode="month" label="Started" value={f.start} onChange={(start) => set({ start })} box={formStyles.third} />
          {f.status !== 'building' && <DateField mode="month" label="Ended" value={f.end} onChange={(end) => set({ end })} box={formStyles.third} placeholder={f.status === 'shipped' ? 'Pick a month' : 'Still going'} emptyLabel={f.status === 'shipped' ? 'Clear' : 'Still going'} />}
          <Field label="Team size" value={f.teamSize} onChangeText={(teamSize) => set({ teamSize: teamSize.replace(/[^0-9]/g, '') })} keyboardType="number-pad" maxLength={5} placeholder="You included" box={formStyles.third} />
          {!full && <ProblemFields place={place} problem={f.problem} outcome={f.outcome} onChange={set} />}
          {long !== '' && <T size="sm" tone="soft" style={formStyles.whole}>That is {long}{f.end ? '' : ' so far'}.</T>}
        </View>
      )}
      {part === 'Problem and result' && (
        <View style={styles.stack}>
          <View style={formStyles.grid}><ProblemFields place={place} problem={f.problem} outcome={f.outcome} onChange={set} /></View>
          <ResultsEditor results={f.results} entries={entries} onChange={(results) => set({ results })} />
        </View>
      )}
      {part === 'Story' && (
        <View style={styles.stack}>
          <Field label="What it is" tall value={f.about} onChangeText={(about) => set({ about })} maxLength={500} placeholder="A few plain sentences" />
          <Improve back task="project" text={f.about} body={{ ...place, field: 'about' }} onUse={(about) => set({ about: about.slice(0, 500) })} />
          <LinesField label="What you did" lines={f.did} onChange={(did) => set({ did })} max={12} maxLength={300} placeholder="Like: Wrote the plan and moved the first table" hint="Enter starts a new line. A resume uses these." />
          <Field label="What you learned" tall value={f.learned} onChangeText={(learned) => set({ learned })} maxLength={1000} placeholder="What you would tell someone starting the same thing" />
          <Improve back task="project" text={f.learned} body={{ ...place, field: 'learned' }} onUse={(learned) => set({ learned })} />
        </View>
      )}
      {part === 'What it has' && (
        <View style={styles.stack}>
          <FeaturesField features={f.features} pictures={f.pictures} onChange={(features) => set({ features })} onPictures={() => setPart('Pictures and icon')} />
          <SkillsField value={f.tech} onChange={(tech) => set({ tech })} />
          <LinkEditor links={f.links} onChange={(links) => set({ links })} />
        </View>
      )}
      {part === 'Pictures and icon' && (
        <View style={styles.stack}>
          <GalleryEditor pictures={f.pictures} cover={f.cover} canUpload={canUpload} onChange={(pictures, cover) => set({ pictures, cover })} />
          <IconField project={{ name: f.name, summary: f.summary, tech: f.tech, kind: f.kind, companyId: f.companyId || undefined, icon: f.icon, iconImage: f.iconImage, iconUrl: f.pictures.find((p) => p.fileId === f.iconImage)?.url }} pictures={f.pictures} onChange={set} />
        </View>
      )}
      {company?.confidential && <T size="sm" tone="soft">{company.name} is confidential. Outside your log this project is written as &quot;a project at {publicName(company)}&quot;, and its pictures and links are never shown.</T>}
      <FormBar onSave={save} onCancel={onCancel} saving={saving} problem={problem} saveLabel={full ? 'Save' : 'Add project'}
        note={<>{next && <Button quiet iconAfter="arrow-right" onPress={() => setPart(next)}>{next}</Button>}{!work.live && <T size="xs" tone="soft">Guest mode: kept until the page is reloaded.</T>}</>} />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: Spacing.three },
  head: { justifyContent: 'space-between' },
  stack: { gap: Spacing.three },
});
