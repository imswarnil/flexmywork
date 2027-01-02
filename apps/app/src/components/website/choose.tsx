// Content, on the Website page: what is on it. The top of the page first (picture, open to work, links,
// resume), then its sections: each can be shown or hidden, dragged to another place, and opened to pick
// what goes in it.
import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Button, Card, Field, Label, Pill, Row, T, Tick, Toggle, Warn } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useNext, type FullImage } from '@/data/next';
import { traceDay } from '@/data/resume-doc';
import { useStore } from '@/data/store';
import { lineOf } from '@/data/use-load';
import { useTheme } from '@/hooks/use-theme';

import { AltField, CoverChoice } from './cover';
import { nameHere, type Parts } from './parts';
import { Rows, type OrderRow } from './rows';
import { CERTIFICATE_LIMIT, flip, isOn, LOG_LIMIT, PART_NAME, PICTURE_LIMIT, picked, type Pick, type Sections, type SitePart } from './site';
import type { SiteDesk } from './use-site';

type SetPart = <K extends keyof Sections>(key: K, value: Sections[K]) => void;
type Option = { id: string; label: string; note?: string };
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Things to tick, and to put in order once they are. */
function PickList({ group, pick, all, onChange, empty }: { group: string; pick: Pick; all: Option[]; onChange: (pick: Pick) => void; empty: string }) {
  const on = picked(pick, all.map((o) => o.id));
  const rows: OrderRow[] = [...on.flatMap((id) => all.find((o) => o.id === id) ?? []), ...all.filter((o) => !on.includes(o.id))].map((o) => {
    const ticked = on.includes(o.id);
    return {
      id: o.id, label: o.label, fixed: !ticked,
      body: <Tick on={ticked} label={o.label} onChange={(yes) => onChange({ show: pick.show, items: yes ? [...on, o.id] : on.filter((x) => x !== o.id) })}><T size="sm">{o.label}</T>{!!o.note && <T size="xs" tone="soft">{o.note}</T>}</Tick>,
    };
  });
  return all.length ? <Rows group={group} rows={rows} onOrder={(items) => onChange({ show: pick.show, items })} /> : <T size="sm" tone="soft">{empty}</T>;
}

/** The pictures of one project. They are asked for only when the person opens the list. */
function ProjectPictures({ id, name, sec, set, full }: { id: string; name: string; sec: Sections; set: SetPart; full: boolean }) {
  const next = useNext();
  const theme = useTheme();
  const [images, setImages] = useState<FullImage[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const chosen = sec.pictures.items;
  const load = () => { setBusy(true); setProblem(null); next.project(id).then((p) => setImages(p.project.images), (e) => setProblem(lineOf(e))).finally(() => setBusy(false)); };
  return (
    <View style={styles.pictures}>
      <Row style={styles.between}><T size="sm" style={styles.flex}>{name}</T>{!images && <Button quiet icon="image" disabled={busy} label={`Choose pictures of ${name}`} onPress={load}>Choose</Button>}</Row>
      {problem && <Warn>{problem}</Warn>}
      {images?.length === 0 && <T size="xs" tone="soft">This project has no pictures now.</T>}
      {!!images?.length && (
        <View style={styles.thumbs}>
          {images.map((i, at) => {
            const on = chosen.includes(i.fileId);
            return (
              <View key={i.fileId} style={styles.thumb}>
                <Image source={{ uri: i.url }} style={[styles.image, { borderColor: on ? '#1fa59c' : theme.line }]} contentFit="cover" accessibilityLabel={i.caption || `Picture ${at + 1} of ${name}`} />
                <Tick on={on} disabled={!on && full} label={`Show picture ${at + 1} of ${name}`} onChange={(yes) => set('pictures', { ...sec.pictures, show: true, items: yes ? [...chosen, i.fileId] : chosen.filter((x) => x !== i.fileId) })}><T size="xs">Show</T></Tick>
              </View>
            );
          })}
        </View>
      )}
      {images?.map((i, at) => chosen.includes(i.fileId) && (
        <AltField key={i.fileId} what={`picture ${at + 1}`} value={sec.pictures.alts?.[i.fileId]} onChange={(alt) => set('pictures', { ...sec.pictures, alts: { ...sec.pictures.alts, [i.fileId]: alt } })} />
      ))}
    </View>
  );
}

export function ChooseStep({ desk, parts }: { desk: SiteDesk; parts: Parts }) {
  const { site, can, live } = desk;
  const store = useStore();
  const [open, setOpen] = useState<SitePart | null>(null);
  const [find, setFind] = useState('');
  const [more, setMore] = useState(false);
  const sec = site.sections, { profile } = parts;
  const set: SetPart = (key, value) => desk.change((now) => ({ ...now, sections: { ...now.sections, [key]: value } }));
  const company = (id?: string) => parts.companies.find((c) => c.id === id);

  // ---- The entries: those chosen first, then the ones a word finds ----
  const q = find.trim().toLowerCase(), chosen = sec.log.items, full = chosen.length >= LOG_LIMIT;
  const entries = [...chosen.flatMap((id) => parts.entries.find((e) => e.id === id) ?? []), ...parts.entries.filter((e) => !chosen.includes(e.id) && (!q || e.text.toLowerCase().includes(q)))];
  const upTo = more || q ? 40 : Math.max(8, chosen.length);
  const withPictures = parts.projects.filter((p) => (p.images.length || p.cover) && picked(sec.projects, parts.projects.map((x) => x.id)).includes(p.id) && !company(p.companyId)?.confidential);
  const picturesFull = sec.pictures.items.length >= PICTURE_LIMIT;

  const skillIds = parts.skills.map((k) => k.id), skillsOn = picked(sec.skills, skillIds);
  const says: Record<SitePart, string> = {
    about: profile.about?.trim() ? 'The about text from your profile.' : 'Your profile has no about text yet.',
    experience: count(picked(sec.experience, parts.companies.map((c) => c.id)).length, 'company', 'companies'),
    projects: count(picked(sec.projects, parts.projects.map((p) => p.id)).length, 'project'),
    log: `${chosen.length} of ${LOG_LIMIT} entries`,
    skills: count(skillsOn.length, 'skill'),
    education: `${count(profile.education?.length ?? 0, 'school')}, ${count(sec.certificates.show ? sec.certificates.items.length : 0, 'certificate')}`,
    contact: 'A plain way to write to you, and your links.',
  };
  const inside: Partial<Record<SitePart, () => ReactNode>> = {
    experience: () => (
      <PickList group="site-companies" pick={sec.experience} onChange={(p) => set('experience', p)} empty="You have no companies yet."
        all={parts.companies.map((c) => ({ id: c.id, label: nameHere(c), note: c.confidential ? `${c.role}. Confidential: shown by this description, never by name.` : c.role }))} />
    ),
    projects: () => (
      <>
        <Toggle on={sec.cases.show} onChange={(show) => set('cases', { ...sec.cases, show })}>Let each project open in full: role, what you did, outcome</Toggle>
        {sec.cases.show && <Toggle on={!!sec.cases.story} onChange={(story) => set('cases', { show: true, story })}>Also show the problem, the results in figures, the features and what you learned</Toggle>}
        <PickList group="site-projects" pick={sec.projects} onChange={(p) => set('projects', p)} empty="You have no projects yet."
          all={parts.projects.map((p) => { const c = company(p.companyId); return { id: p.id, label: c?.confidential ? `a project at ${nameHere(c)}` : p.name, note: c ? (c.confidential ? 'Its name, pictures and links are not shown.' : c.name) : 'Side project' }; })} />
        <Label>Project pictures</Label>
        {!can.pictures ? <T size="xs" tone="soft">Pictures on public pages are not switched on yet.</T> : (
          <>
            <T size="xs" tone="soft">Your pictures are private. Only the ones you tick are copied to a public place when your page is published, and the copies are removed when you take them off. {sec.pictures.items.length} of {PICTURE_LIMIT} chosen.</T>
            {sec.cases.show ? withPictures.map((p) => <ProjectPictures key={p.id} id={p.id} name={p.name} sec={sec} set={set} full={picturesFull} />) : <T size="xs" tone="soft">Pictures show when a project is opened. Switch that on to choose some.</T>}
            {sec.cases.show && withPictures.length === 0 && <T size="xs" tone="soft">None of these projects has a picture. You can add some in Projects.</T>}
          </>
        )}
      </>
    ),
    log: () => (
      <>
        <T size="xs" tone="soft">Only the ones you tick, shown as you wrote them.{parts.privateCount > 0 ? ` ${count(parts.privateCount, 'personal entry is', 'personal entries are')} not listed and can never be chosen.` : ''}{parts.confidentialCount > 0 ? ` ${parts.confidentialCount} from confidential companies are left out too.` : ''}</T>
        <Field value={find} onChangeText={setFind} placeholder="Find an entry by a word" accessibilityLabel="Find an entry" />
        {entries.length === 0 && <T size="sm" tone="soft">{q ? 'No entry has that word.' : 'Your log has no entries to show yet.'}</T>}
        {entries.slice(0, upTo).map((e) => {
          const on = chosen.includes(e.id);
          return <Tick key={e.id} on={on} disabled={!on && full} label={e.text} onChange={(yes) => set('log', { show: true, items: yes ? [...chosen, e.id] : chosen.filter((x) => x !== e.id) })}><T size="sm" numberOfLines={3}>{e.text}</T><T size="xs" tone="soft">{traceDay(e.date)}</T></Tick>;
        })}
        {entries.length > upTo && (more || q ? <T size="xs" tone="soft">Showing {upTo}. Type a word to find the rest.</T> : <Row><Button quiet onPress={() => setMore(true)}>Show more entries</Button></Row>)}
        {live && store.more && <Row><Button quiet onPress={store.loadMore}>Load older entries</Button></Row>}
      </>
    ),
    skills: () => (parts.skills.length === 0 ? <T size="sm" tone="soft">You have no skills yet.</T> : (
      <Row>{parts.skills.map((k) => <Pill key={k.id} selected={skillsOn.includes(k.id)} onPress={() => set('skills', { show: true, items: skillsOn.includes(k.id) ? skillsOn.filter((x) => x !== k.id) : [...skillsOn, k.id] })}>{k.name}</Pill>)}</Row>
    )),
    education: () => (
      <>
        <Toggle on={sec.education.show} onChange={(show) => set('education', { show })}>Schools and degrees</Toggle>
        <Label>Certificates</Label>
        {parts.certificates.length === 0 ? <T size="xs" tone="soft">Documents you file as certificates can be listed here, by name and year. The file itself is not shown.</T>
          : <T size="xs" tone="soft">By name and year. The file itself is not shown.</T>}
        {parts.certificates.map((c) => {
          const items = sec.certificates.show ? sec.certificates.items : [], on = items.includes(c.id);
          return <Tick key={c.id} on={on} disabled={!on && items.length >= CERTIFICATE_LIMIT} label={c.name} onChange={(yes) => { const next = yes ? [...items, c.id] : items.filter((x) => x !== c.id); set('certificates', { show: next.length > 0, items: next }); }}><T size="sm">{c.name}</T>{!!c.date && <T size="xs" tone="soft">{c.date.slice(0, 4)}</T>}</Tick>;
        })}
      </>
    ),
  };

  return (
    <>
      <Card>
        <Label>The top of the page</Label>
        <T size="sm" tone="soft">Your name, what you do and where you are always show.</T>
        {can.pictures ? <Toggle on={sec.photo.show} onChange={(show) => set('photo', { ...sec.photo, show })}>Your picture</Toggle> : <T size="xs" tone="soft">Your picture and a resume to download can be added once files on public pages are switched on.</T>}
        {can.pictures && sec.photo.show && !profile.avatar && !profile.avatarUrl && <T size="xs" tone="soft">You have no picture yet. Add one on the You page.</T>}
        {can.pictures && sec.photo.show && (!!profile.avatar || !!profile.avatarUrl) && <AltField what="your picture" value={sec.photo.alt} onChange={(alt) => set('photo', { show: true, alt })} />}
        {can.pictures && <CoverChoice cover={sec.cover} onChange={(cover) => set('cover', cover)} onLeave={desk.leave} />}
        <Toggle on={sec.open.show} onChange={(show) => set('open', { ...sec.open, show })}>Open to work</Toggle>
        {sec.open.show && <Field label="What you look for" tall value={sec.open.looking} maxLength={400} placeholder="A backend role on a small team, remote or in Lisbon." onChangeText={(looking) => set('open', { show: true, looking })} />}
        <Toggle on={sec.links.show} onChange={(show) => set('links', { show })}>Your links</Toggle>
        {can.pictures && (
          <>
            <Toggle on={sec.resume.show} onChange={(show) => set('resume', { show: show && parts.pdfs.length > 0, fileId: sec.resume.fileId || (show ? parts.pdfs[0]?.id ?? '' : '') })}>A resume to download</Toggle>
            {parts.pdfs.length === 0 ? <T size="xs" tone="soft">Add your resume as a PDF in Documents first.</T> : sec.resume.show && (
              <>
                <T size="xs" tone="soft">Anyone with your link can download it, so check it for your phone number and address.</T>
                {parts.pdfs.slice(0, 8).map((f) => <Tick key={f.id} on={sec.resume.fileId === f.id} label={f.name} onChange={() => set('resume', { show: true, fileId: f.id })}><T size="sm">{f.name}</T></Tick>)}
              </>
            )}
          </>
        )}
      </Card>
      <Card>
        <Label>Sections</Label>
        <T size="sm" tone="soft">Drag to put them in your order. Open one to choose what is in it.</T>
        <Rows group="site-order" onOrder={(ids) => desk.change((now) => ({ ...now, order: ids as SitePart[] }))}
          rows={site.order.map((part) => ({
            id: part, label: PART_NAME[part],
            body: (
              <View style={styles.part}>
                <Toggle on={isOn(site, part)} onChange={(show) => desk.change((now) => flip(now, part, show))}><T bold>{PART_NAME[part]}</T></Toggle>
                {isOn(site, part) && (
                  <Row style={styles.between}>
                    <T size="xs" tone="soft" style={styles.flex}>{says[part]}</T>
                    {inside[part] && <T size="xs" bold accessibilityRole="button" accessibilityState={{ expanded: open === part }} accessibilityLabel={`${open === part ? 'Close' : 'Choose'}: ${PART_NAME[part]}`} onPress={() => setOpen(open === part ? null : part)} style={styles.link}>{open === part ? 'Done' : 'Choose'} <Icon name={open === part ? 'chevron-up' : 'chevron-down'} size={12} /></T>}
                  </Row>
                )}
                {isOn(site, part) && open === part && <View style={styles.inside}>{inside[part]?.()}</View>}
              </View>
            ),
          }))} />
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  between: { justifyContent: 'space-between', flexWrap: 'nowrap' },
  part: { gap: 2 },
  inside: { gap: Spacing.two + 2, paddingVertical: Spacing.two },
  link: { textDecorationLine: 'underline', paddingVertical: 4 },
  pictures: { gap: Spacing.two },
  thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  thumb: { width: 108, gap: 4 },
  image: { width: 108, height: 72, borderRadius: 10, borderWidth: 2 },
});
