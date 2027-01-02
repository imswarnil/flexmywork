// The small things under an entry. `Values` are what it has: company, project, skills, tags, links; press
// one to change it. `Tools` are the ways to add or change each of them, without leaving the list. Both show while an entry is being
// changed; before that `Marks` shows the same things small at its foot, each with its name on hover.
import { useState, type ReactNode } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { DateField } from '@/components/date-field';
import { Icon, type IconName } from '@/components/icon';
import { CompanyMark, ProjectMark, companyOptions, projectOptions } from '@/components/marks';
import { PickerList, type Option } from '@/components/picker';
import { Drop, IconButton, MenuItem } from '@/components/popover';
import { useSkillOptions } from '@/components/projects/fields';
import { SkillIcon } from '@/components/skill-icon';
import { Button, Field, Row, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useWorkData } from '@/data/next';
import { host } from '@/data/project';
import type { EntryDraft } from '@/data/repo';
import { KIND, type Entry, type Kind } from '@/data/sample';
import { useStore } from '@/data/store';
import { useWork } from '@/data/work';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';
import { useLive } from '@/lib/session';

import { GifPicker, gifsOn } from './gif-picker';
import { inCompany, inProject, placeOf } from './place';
import type { Edit } from './use-edit';

type What = 'company' | 'project' | 'skills' | 'tags' | 'links' | 'gif' | 'kind';
type Props = { entry: Entry; edit: Edit };

/** One chip: words, a small picture, and light on hover. Used as the face of every menu here. */
function Chip({ lead, icon, children, plain, on }: { lead?: ReactNode; icon?: IconName; children?: string; /** A tool and not a value: no ground of its own. */ plain?: boolean; on?: boolean }) {
  const theme = useTheme();
  return (
    <View style={[styles.chip, { backgroundColor: on ? theme.text : plain ? 'transparent' : theme.backgroundSelected, borderColor: plain && !on ? theme.line : 'transparent' }]}>
      {lead ?? (icon && <Icon name={icon} size={12} color={on ? theme.background : theme.textSecondary} />)}
      {!!children && <T size="xs" numberOfLines={1} style={[styles.words, { color: on ? theme.onText : plain ? theme.textSecondary : theme.text2 }]}>{children}</T>}
    </View>
  );
}

function useMenus({ entry, edit }: Props) {
  const work = useWorkData(), more = useWork();
  const live = useLive();
  const { entries } = useStore();
  const skills = useSkillOptions(entry.skills);
  const place = placeOf(entry, work.companies, work.projects);
  const save = (change: Partial<EntryDraft>) => { edit.save(change); };
  const flip = (all: string[], one: string, max: number) => (all.includes(one) ? all.filter((x) => x !== one) : all.length < max ? [...all, one] : all);
  const menu: Record<What, (close: () => void) => ReactNode> = {
    kind: (close) => <View style={styles.menu}>{(Object.keys(KIND) as Kind[]).map((k) => <MenuItem key={k} selected={entry.kind === k} onPress={() => { close(); if (k !== entry.kind) save({ kind: k }); }}>{KIND[k].label}</MenuItem>)}</View>,
    company: (close) => (
      <PickerList close={close} value={place.company ? [place.company.id] : []} options={companyOptions(work.companies)} empty="No companies yet. Type a name to add the first."
        onPick={(id) => { close(); track('company_picked', { is_new: false }); save(inCompany(id === place.company?.id ? '' : id)); }}
        onAdd={async (name) => { const c = await work.saveCompany({ name: name.slice(0, 80) }); if (typeof c === 'string') return c; track('company_picked', { is_new: true }); save(inCompany(c.id)); return null; }} />
    ),
    project: (close) => (
      <PickerList close={close} value={place.project ? [place.project.id] : []} empty="No projects yet. Type a name to add the first."
        // Those of the entry's company come first; the rest are still there.
        options={projectOptions([...work.projects].sort((a, b) => +(b.companyId === place.company?.id) - +(a.companyId === place.company?.id)), work.companies)}
        onPick={(id) => { close(); track('project_picked', { is_new: false }); save(id === place.project?.id ? inCompany(place.company?.id) : inProject(work.projects.find((p) => p.id === id))); }}
        onAdd={async (name) => { const p = await work.saveProject({ name: name.slice(0, 80), companyId: place.company?.id }); if (typeof p === 'string') return p; track('project_picked', { is_new: true }); save(inProject(p)); return null; }} />
    ),
    skills: (close) => {
      const mine = entry.skills ?? [];
      return <PickerList close={close} many skills value={mine} options={skills} empty="No skills yet. Type one to add it." onPick={(id) => save({ skills: flip(mine, id, 10) })}
        onAdd={(name) => { const known = skills.find((o) => o.label.toLowerCase() === name.toLowerCase())?.id ?? name.slice(0, 40); if (!mine.includes(known)) edit.save({ skills: flip(mine, known, 10) }).then(() => { if (live) more.reload(); }); }} />;
    },
    tags: (close) => {
      const all: Option[] = [...new Set([...entry.tags, ...entries.flatMap((e) => e.tags)])].map((t) => ({ id: t, label: t }));
      return <PickerList close={close} many value={entry.tags} options={all} empty="No tags yet. Type one to add it." onPick={(t) => save({ tags: flip(entry.tags, t, 10) })}
        onAdd={(name) => { const t = name.toLowerCase().replace(/^#/, '').trim().replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32); if (t && !entry.tags.includes(t)) save({ tags: flip(entry.tags, t, 10) }); }} />;
    },
    links: () => <LinksMenu entry={entry} edit={edit} />,
    gif: (close) => <View style={styles.menu}>{!!entry.gif && <MenuItem icon="x" onPress={() => { close(); save({ gif: '' }); }}>Remove the GIF</MenuItem>}<GifPicker bare onPick={(g) => { close(); save({ gif: g.gif }); }} onOff={close} /></View>,
  };
  return { menu, place, save, iconOf: (name: string) => skills.find((o) => o.id === name)?.icon };
}

const linksOf = (e: Entry) => e.links ?? (e.link ? [e.link] : []);
const full = (url: string) => (/^https?:\/\//i.test(url) ? url : `https://${url}`);
function LinksMenu({ entry, edit }: Props) {
  const [url, setUrl] = useState('');
  const links = linksOf(entry), typed = url.trim(), fine = /^(https?:\/\/)?[^\s/:@]+\.[^\s:@]+(:\d+)?(\/\S*)?$/i.test(typed);
  const add = () => { if (!fine) return; edit.save({ links: [...links, full(typed)] }); setUrl(''); };
  return (
    <View style={styles.linkMenu}>
      {links.map((l) => (
        <Row key={l} style={styles.linkRow}>
          <Pressable accessibilityRole="link" accessibilityLabel={`Open ${host(l)}`} onPress={() => { if (/^(https?:\/\/)?[^\s:]+(:\d+)?(\/|$)/i.test(l)) Linking.openURL(full(l)).catch(() => {}); }} style={styles.linkWords}><Icon name="external-link" size={14} tone="soft" /><T size="sm" numberOfLines={1} style={styles.words}>{host(l)}</T></Pressable>
          <IconButton icon="x" size={30} tone="soft" label={`Remove ${host(l)}`} onPress={() => edit.save({ links: links.filter((x) => x !== l) })} />
        </Row>
      ))}
      {links.length < 5 && <Field label={links.length ? 'Add another link' : 'Add a link'} value={url} onChangeText={setUrl} onSubmitEditing={add} maxLength={300} autoFocus autoCapitalize="none" autoCorrect={false} inputMode="url" placeholder="Paste an address" />}
      {typed !== '' && <Row><Button onPress={add} disabled={!fine} icon="plus">Add</Button></Row>}
    </View>
  );
}

export function Values(props: Props) {
  const { entry } = props;
  const { menu, place, iconOf } = useMenus(props);
  const links = linksOf(entry);
  if (!place.company && !place.project && !place.typed && !entry.skills?.length && !entry.tags.length && !links.length) return null;
  const drop = (key: string, hint: string, face: ReactNode, what: What) => <Drop key={key} bare scroll={false} width={300} hint={hint} label={face} menu={menu[what]} style={styles.drop} />;
  return (
    <Row gap={6}>
      {place.company && drop('c', `Company: ${place.company.name}. Press to change it.`, <Chip lead={<CompanyMark name={place.company.name} icon={place.company.icon} size={15} />}>{place.company.name}</Chip>, 'company')}
      {place.project && drop('p', `Project: ${place.project.name}. Press to change it.`, <Chip lead={<ProjectMark project={place.project} size={15} />}>{place.project.name}</Chip>, 'project')}
      {place.typed && drop('w', `Project: ${place.typed}. Press to change it.`, <Chip icon="folder">{place.typed}</Chip>, 'project')}
      {entry.skills?.map((k) => drop(`s${k}`, `Skill: ${k}. Press to change the skills.`, <Chip lead={<SkillIcon name={k} icon={iconOf(k)} size={13} />}>{k}</Chip>, 'skills'))}
      {entry.tags.map((t) => drop(`t${t}`, `Tag: ${t}. Press to change the tags.`, <Chip icon="hash">{t}</Chip>, 'tags'))}
      {links.map((l) => drop(`l${l}`, `Link: ${host(l)}. Press to open or change it.`, <Chip icon="link">{host(l)}</Chip>, 'links'))}
    </Row>
  );
}

/** What an entry has, small, at its foot: company and project, then as many skills as fit and "+3" for the rest. */
export function Marks({ entry }: { entry: Entry }) {
  const work = useWorkData(), skills = useSkillOptions(entry.skills), place = placeOf(entry, work.companies, work.projects), mine = entry.skills ?? [], links = linksOf(entry);
  const [width, setWidth] = useState(0), project = place.project?.name ?? place.typed;
  if (!place.company && !project && !mine.length && !entry.tags.length && !links.length) return null;
  const one = (key: string, name: string, face: ReactNode) => <View key={key} accessible accessibilityLabel={name} role="img" {...({ title: name } as object)}>{face}</View>;
  const room = Math.floor((width - (place.company ? MARK : 0) - (project ? NAME : 0) - REST) / MARK), fit = Math.max(1, Math.min(mine.length, room));
  const more = [...mine.slice(fit), ...entry.tags.map((t) => `#${t}`), ...links.map(host)];
  return (
    <View style={styles.marks} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {place.company && one('c', place.company.name, <CompanyMark name={place.company.name} icon={place.company.icon} size={18} />)}
      {!!project && one('p', project, <View style={styles.markName}>{place.project ? <ProjectMark project={place.project} size={18} /> : <Icon name="folder" size={15} tone="soft" />}<T size="xs" tone="soft" numberOfLines={1} style={styles.words}>{project}</T></View>)}
      {width > 0 && mine.slice(0, fit).map((k) => one(`s${k}`, k, <SkillIcon name={k} icon={skills.find((o) => o.id === k)?.icon} size={17} />))}
      {width > 0 && more.length > 0 && one('m', more.join(', '), <T size="xs" tone="soft">+{more.length}</T>)}
    </View>
  );
}
// Widths at the foot of an entry: one small picture with its gap, a project with its name, and the "+3".
const MARK = 26, NAME = 176, REST = 34;

export function Tools({ today, onRemove, ...props }: Props & { today: string; /** Its day, as 2027-01-01. '' for one that has none (read from a resume). */ onRemove: () => void } & { day: string }) {
  const { entry, day } = props;
  const { menu, place, save } = useMenus(props);
  const live = useLive();
  const tool = (what: What, icon: IconName, words: string, hint: string, lead?: ReactNode, width = 300) => <Drop bare scroll={what === 'gif' || what === 'kind'} width={width} hint={hint} label={<Chip plain icon={icon} lead={lead}>{words}</Chip>} menu={menu[what]} style={styles.drop} />;
  return (
    <View style={styles.tools} accessibilityLabel="Change this entry" role="group">
      {tool('kind', 'circle', KIND[entry.kind].label, `Kind: ${KIND[entry.kind].label}. Press to change it.`, <View style={[styles.dot, { backgroundColor: KIND[entry.kind].color }]} />, 190)}
      {/* The company and the project, once set, are changed by pressing their own chip above. */}
      {!place.company && !place.project && tool('company', 'briefcase', 'Company', 'Set the company')}
      {!place.project && !place.typed && tool('project', 'folder', 'Project', 'Set the project')}
      {tool('skills', 'award', 'Skill', 'Set the skills this entry shows')}
      {tool('tags', 'hash', 'Tag', 'Set the tags')}
      {day !== '' && <DateField value={day} max={today} onChange={(date) => { if (date && date !== day) save({ date }); }} trigger={<Chip plain icon="calendar">Day</Chip>} />}
      {tool('links', 'link', 'Link', 'Add or change a link')}
      {live && gifsOn() && tool('gif', 'image', 'GIF', entry.gif ? 'Change the GIF' : 'Add a GIF', undefined, 340)}
      <Pressable onPress={() => save({ sensitive: !entry.sensitive })} accessibilityRole="switch" accessibilityState={{ checked: !!entry.sensitive }} accessibilityLabel="Personal" {...({ title: 'Personal stays in your log, out of resumes and answers.' } as object)}><Chip plain on={!!entry.sensitive} icon={entry.sensitive ? 'lock' : 'unlock'}>Personal</Chip></Pressable>
      <Pressable onPress={onRemove} accessibilityRole="button" accessibilityLabel="Remove this entry" {...({ title: 'Remove this entry' } as object)}><Chip plain icon="trash-2" /></Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  drop: { maxWidth: '100%' },
  marks: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 22, overflow: 'hidden' },
  markName: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: NAME - 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 7, minHeight: 26, paddingHorizontal: 7, maxWidth: 260 },
  words: { flexShrink: 1 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  tools: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, minHeight: 26, alignItems: 'center' },
  menu: { padding: 4, gap: 2 },
  linkMenu: { padding: Spacing.two + 4, gap: Spacing.two },
  linkRow: { flexWrap: 'nowrap', justifyContent: 'space-between' },
  linkWords: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flex: 1, minWidth: 0, minHeight: 32 },
});
