// Adding a dream company, and changing what is looked for there. First whose openings: a name from our list, one found at a hiring
// system by its name, or a page the person gives. Beside it, what they want there. The window is wide, so nothing has to be scrolled to.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Fold } from '@/components/claude';
import { FormBar, RemoveAsk, listOf } from '@/components/forms';
import { Icon, type IconName } from '@/components/icon';
import { CompanyMark } from '@/components/marks';
import { PlaceField } from '@/components/place-field';
import { Cols, IconButton, Sheet } from '@/components/popover';
import { Button, Field, Label, Pill, Row, T, Tile, Warn } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useCompanyList } from '@/data/companies-list';
import { asAddress, fieldsOf, findCompanies, systemOf } from '@/data/find-companies';
import type { Job } from '@/data/live';
import { useMore, type FoundList, type Watch } from '@/data/more';
import { oneRole, roleIdeas } from '@/data/role-ideas';
import { useStore } from '@/data/store';
import { lineOf } from '@/data/use-load';
import { useWork } from '@/data/work';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';

const MOST_ROLES = 10;
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const secure = (typed: string) => { const t = typed.trim(); return !t || /^https?:\/\//i.test(t) ? t.replace(/^http:/i, 'https:') : `https://${t}`; };
const bare = (url: string) => url.replace(/^https?:\/\/(?:www\.)?/, '').replace(/\/$/, '');

/** What adding one does. */
const NEXT: [IconName, string][] = [
  ['search', 'We read its public list of openings now, and again when you open the app. The company is not told.'],
  ['check', 'You see the ones that fit your roles, held against your log.'],
  ['map', 'For the one you want most, make a plan for what is missing, or a resume.'],
];
type Chosen = { name: string; url: string; site: string; icon?: string; about?: string; from: 'list' | 'found' | 'own' };

function Line({ name, icon, note, end, onPress }: { name: string; icon?: string; note: string; end?: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${name}, ${note}`} style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.line, hovered && { backgroundColor: theme.hover }]}>
      <CompanyMark name={name} icon={icon} size={30} />
      <View style={styles.words}><T bold numberOfLines={1}>{name}</T><T size="sm" tone="soft" numberOfLines={1}>{note}</T></View>
      {end ? <T size="sm" tone="soft">{end}</T> : <Icon name="plus" size={16} tone="soft" />}
    </Pressable>
  );
}

/** Whose openings: the box, and what it finds. */
function Which({ typed, setTyped, onPick, jobs, watches, onOpen }: { typed: string; setTyped: (t: string) => void; onPick: (c: Chosen) => void; jobs: Job[]; watches: Watch[]; onOpen: (w: Watch) => void }) {
  const theme = useTheme(), more = useMore(), all = useCompanyList();
  const [busy, setBusy] = useState(false), [found, setFound] = useState<{ name: string; lists: FoundList[] } | null>(null), [problem, setProblem] = useState('');
  const name = typed.trim(), address = asAddress(name), mine = (n: string) => watches.find((w) => same(w.company, n));
  const hits = address ? findCompanies(all, new URL(address.url).hostname.replace(/^www\./, ''), 3) : findCompanies(all, name), known = hits.some((c) => same(c.name, name)), looked = found && same(found.name, name) ? found : null;
  const applied = [...new Set(jobs.map((j) => j.company.trim()).filter((c) => c && !mine(c)))].slice(0, 4);
  const own = () => onPick(address ? { name: address.name, url: address.url, site: new URL(address.url).origin, from: 'own' } : { name, url: '', site: '', from: 'own' });
  const look = async () => {
    setBusy(true); setProblem('');
    try { setFound({ name, lists: await more.findCompany(name) }); } catch (e) { setProblem(lineOf(e)); }
    setBusy(false);
  };
  const enter = () => { if (!name || busy) return; if (address && !hits.length) own(); else if (hits.length) { const c = hits[0]; if (mine(c.name)) onOpen(mine(c.name)!); else onPick({ ...c, site: `https://${c.site}`, from: 'list' }); } else if (!looked) look(); };
  return (
    <>
      <Field label="Company" value={typed} onChangeText={(t) => { setTyped(t); setProblem(''); }} onSubmitEditing={enter} maxLength={200} autoFocus autoCapitalize="none" autoCorrect={false} placeholder="Its name or its website" />
      {name === '' ? <>
        {applied.length > 0 && <View style={styles.part}><Label>You saved a job there</Label><Row gap={6}>{applied.map((c) => <Pill key={c} icon="bookmark" onPress={() => setTyped(c)}>{c}</Pill>)}</Row></View>}
        {all.length > 0 && <View style={styles.part}><Label>Or look around</Label><Row gap={6}>{fieldsOf(all).map((f) => <Pill key={f} onPress={() => setTyped(f)}>{f}</Pill>)}</Row>
          <T size="sm" tone="soft">{all.length} companies are ready to pick. Any other can be added by its name or website.</T></View>}
      </> : <View style={[styles.list, { borderColor: theme.line }]}>
        {hits.map((c) => { const w = mine(c.name); return <Line key={c.name} name={c.name} icon={w?.icon} note={`${c.about} · ${c.site}`} end={w ? 'Already yours' : undefined} onPress={() => (w ? onOpen(w) : onPick({ ...c, site: `https://${c.site}`, from: 'list' }))} />; })}
        {address && !hits.length && <Line name={address.name} note={`Read the openings at ${bare(address.url)}`} onPress={own} />}
        {looked?.lists.map((l) => <Line key={l.url} name={name} note={[`${l.count} ${l.count === 1 ? 'opening' : 'openings'} at ${l.at}`, ...l.some.map((s) => s.title)].join(' · ')} onPress={() => onPick({ name, url: l.url, site: '', from: 'found' })} />)}
        {!address && !known && (looked ? <View style={styles.under}>
          <T size="sm" tone="soft">{looked.lists.length ? 'Is one of these the company you mean? Look at the openings: another company can have the same name.' : `No list of openings found under "${name}".`}</T>
          <Row><Button quiet icon="link" onPress={own}>{looked.lists.length ? 'None of these' : 'Add its website instead'}</Button></Row>
        </View> : name.length > 1 && <View style={styles.under}><Row><Button quiet={hits.length > 0} icon="search" onPress={look} disabled={busy}>{busy ? 'Looking.' : hits.length ? `Look for "${name}" instead` : `Look for ${name}`}</Button></Row>
          {!hits.length && <T size="sm" tone="soft">It is not on our list. We ask the hiring systems if they keep openings under this name.</T>}</View>)}
      </View>}
      {problem !== '' && <Warn>{problem}</Warn>}
    </>
  );
}

type Props = { /** One to change. */ start?: Watch; role: string; jobs: Job[]; watches: Watch[]; onSaved: (w: Watch, said: string) => void; onOpen: (w: Watch) => void; onRemove?: () => Promise<string | null>; onClose: () => void };
export function CompanyWindow({ start, role, jobs, watches, onSaved, onOpen, onRemove, onClose }: Props) {
  const more = useMore(), theme = useTheme(), { profile } = useStore(), { companies, skills } = useWork();
  const [typed, setTyped] = useState('');
  const [one, setOne] = useState<Chosen | null>(start ? { name: start.company, url: start.url, site: start.site ?? '', icon: start.icon, from: 'own' } : null);
  const [titles, setTitles] = useState<string[]>(start ? start.titles : role ? [oneRole(role)] : []), [title, setTitle] = useState('');
  const [f, setF] = useState({ keywords: start?.keywords.join(', ') ?? '', exclude: start?.exclude?.join(', ') ?? '', place: start?.place ?? '' });
  const [saving, setSaving] = useState(false), [problem, setProblem] = useState<string | null>(null);
  const ideas = roleIdeas({ target: profile.targetRole, held: [...companies].sort((x, y) => (y.start || '').localeCompare(x.start || '')).map((c) => c.role), skills: skills.filter((s) => !s.wantToLearn).map((s) => s.name), most: 6 }).filter((i) => !titles.some((t) => same(t, i.role)));
  const add = (text: string) => { const fresh = listOf(text).filter((t) => !titles.some((x) => same(x, t))); setTitles([...titles, ...fresh].slice(0, MOST_ROLES)); setTitle(''); };
  const save = async () => {
    if (!one?.name.trim()) return setProblem('Say which company first.');
    setSaving(true); setProblem(null);
    try {
      const url = secure(one.url), all = [...titles, ...listOf(title)].slice(0, MOST_ROLES);
      let watch = await more.saveWatch({ id: start?.id, company: one.name.trim(), url, site: secure(one.site), titles: all, keywords: listOf(f.keywords).slice(0, 20), exclude: listOf(f.exclude).slice(0, 10), place: f.place.trim() }), said = `${watch.company} is saved.`;
      track('watch_saved', { is_new: !start, with_link: !!watch.url });
      if (!start) track('company_named', { from: one.from });
      if (watch.url && !watch.lastChecked) try { const out = await more.checkWatch(watch.id); watch = out.watch; said = out.message; track('watch_checked', { result: out.result, matches: out.matches, fresh: out.fresh.length }); } catch (e) { said = `${watch.company} is saved. ${lineOf(e)}`; }
      onSaved(watch, said);
    } catch (e) { setProblem(lineOf(e)); setSaving(false); }
  };
  const system = one ? systemOf(one.url) : '';
  const foot = one ? <FormBar onSave={save} onCancel={onClose} saving={saving} problem={problem} saveLabel={start ? 'Save' : one.url ? 'Add and look now' : 'Add without openings'} /> : undefined;
  const wishes = (
    <View style={styles.part}>
      <Label>What you want there</Label>
      {titles.length > 0 && <Row gap={6}>{titles.map((t) => <Pill key={t} selected onRemove={() => setTitles(titles.filter((x) => x !== t))}>{t}</Pill>)}</Row>}
      <Field label="Roles" value={title} onChangeText={(t) => (t.endsWith(',') ? add(t) : setTitle(t))} onSubmitEditing={() => add(title)} maxLength={120} placeholder={titles.length ? 'Another role' : 'Like: Backend engineer'} hint={titles.length ? undefined : role ? `With none, we look for "${oneRole(role)}", from your profile.` : 'With none, we show you every opening.'} />
      {ideas.length > 0 && <Row gap={6}>{ideas.slice(0, 4).map((i) => <Pill key={i.role} icon="plus" label={`Add ${i.role}. ${i.why}`} onPress={() => add(i.role)}>{i.role}</Pill>)}</Row>}
      <PlaceField remote many label="Place" value={f.place} onChange={(place) => setF({ ...f, place })} maxLength={120} placeholder="Anywhere" hint="Openings that name another place are left out." />
      <Fold title="More wishes">
        <Field label="Words the job should hold" value={f.keywords} onChangeText={(keywords) => setF({ ...f, keywords })} autoCapitalize="none" placeholder="payments, python" />
        <Field label="Leave out titles with" value={f.exclude} onChangeText={(exclude) => setF({ ...f, exclude })} autoCapitalize="none" placeholder="intern, manager" />
      </Fold>
    </View>
  );
  return (
    <Sheet open onClose={onClose} title={start ? start.company : 'Add a dream company'} icon="star" width={one ? 880 : 680} foot={foot}>
      <View style={styles.sheet}>
        {!one ? <><T tone="soft">We read its openings, keep the ones that fit you, and show you new ones when you open the app.</T><Which typed={typed} setTyped={setTyped} onPick={(c) => { setOne(c); setProblem(null); }} jobs={jobs} watches={watches} onOpen={onOpen} /></>
          : <Cols side={wishes} sideWidth={380}>
            <View style={[styles.card, { borderColor: theme.line, backgroundColor: theme.backgroundElement }]}>
              <CompanyMark name={one.name || '?'} icon={one.icon} size={44} />
              <View style={styles.words}><T size="lg" bold numberOfLines={1}>{one.name || 'Your company'}</T><T size="sm" tone="soft" numberOfLines={1}>{[one.about, one.site ? bare(one.site) : !system && one.url ? bare(one.url) : ''].filter(Boolean).join(' · ') || (one.url ? `Openings at ${system}` : 'No page to read yet')}</T></View>
              {!start && <IconButton icon="x" label="Another company" onPress={() => { setOne(null); setProblem(null); }} />}
            </View>
            {(one.from === 'own') && <>
              <Field label="Name" value={one.name} onChangeText={(name) => setOne({ ...one, name })} maxLength={120} />
              <Field label="Its website or careers page" value={one.url} onChangeText={(url) => setOne({ ...one, url })} maxLength={300} autoCapitalize="none" autoFocus={!one.url} placeholder="company.com/careers" hint="From the front page we look for its careers page ourselves." />
            </>}
            {one.from === 'found' && <Field label="Its website" value={one.site} onChangeText={(site) => setOne({ ...one, site })} maxLength={300} autoCapitalize="none" placeholder="Optional: company.com" hint="Only for its picture." />}
            {!start && <View style={styles.part}>{NEXT.map(([icon, text]) => <View key={icon} style={styles.next}><Tile icon={icon} size={30} /><T size="sm" tone="soft" style={styles.words}>{text}</T></View>)}</View>}
            {start && onRemove && <RemoveAsk what={start.company} note="Jobs you saved from it, and your plan, stay." onRemove={onRemove} />}
          </Cols>}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: Spacing.three, padding: Spacing.three + 4 },
  part: { gap: Spacing.two + 2 },
  list: { borderWidth: 1, borderRadius: Radius.card, padding: 6, gap: 2 },
  line: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 4, borderRadius: Radius.control, paddingVertical: 8, paddingHorizontal: 10 },
  words: { flex: 1, minWidth: 0, gap: 1 },
  next: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 4 },
  under: { gap: Spacing.two, padding: 10 },
  card: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, borderWidth: 1, borderRadius: Radius.card, padding: Spacing.three },
});
