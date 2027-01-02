// Find openings by role: two public job lists are asked at a press (services/app/src/find.mjs), and what fits comes first. Each opening
// says which list it came from and opens there, which is what those lists ask for. Nothing is kept until it is saved. A search worth
// repeating becomes an alert at one more press.
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { SeePro } from '@/components/billing/see-pro';
import { Button, Card, Field, Notice, Pill, Row, T, Warn } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useAlerts, type Alert } from '@/data/alerts';
import { useJobs, type FoundList } from '@/data/jobs';
import type { Job } from '@/data/live';
import type { RoleIdea } from '@/data/role-ideas';
import { lineOf } from '@/data/use-load';
import { track } from '@/lib/analytics';
import { useLive } from '@/lib/session';

import { dayWords, OpeningCard, savedAs } from './opening';

/** Roles in a box, with commas: up to three. */
export const rolesIn = (text: string) => text.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 3);
/** The country of a place like "Budapest, Hungary". */
export const countryOf = (place: string) => (place.includes(',') ? place.split(',').pop()!.trim() : '');

/** Roles a person may want, as buttons that fill the box. */
export function RoleIdeas({ ideas, roles, onPick }: { ideas: RoleIdea[]; roles: string; onPick: (roles: string) => void }) {
  const now = rolesIn(roles).map((r) => r.toLowerCase()), left = ideas.filter((i) => !now.includes(i.role.toLowerCase()));
  if (!left.length || now.length >= 3) return null;
  return <Row gap={6}><T size="sm" tone="soft">Ideas:</T>{left.map((i) => <Pill key={i.role} icon="plus" label={`Add ${i.role}. ${i.why}`} onPress={() => onPick([...rolesIn(roles), i.role].join(', '))}>{i.role}</Pill>)}</Row>;
}

type Props = { role: string; /** Where they live, like "Budapest, Hungary": the country is its last part. */ home: string; ideas: RoleIdea[]; jobs: Job[]; alerts: Alert[]; onAlert: (a: Alert) => void; onApply: (id: string) => void; onSaved: (job: Job, note: string) => void; onPlan: (job: Job) => void };
export function FindJobs({ role, home, ideas, jobs, alerts, onAlert, onApply, onSaved, onPlan }: Props) {
  const api = useJobs(), alertsApi = useAlerts(), live = useLive();
  const [roles, setRoles] = useState(role), [country, setCountry] = useState(countryOf(home)), [out, setOut] = useState<(FoundList & { titles: string[]; country: string }) | null>(null), [busy, setBusy] = useState(false), [problem, setProblem] = useState<string | null>(null), [keeping, setKeeping] = useState(false);
  const titles = rolesIn(roles);
  const find = async () => {
    if (busy || !titles.length) return;
    setBusy(true); setProblem(null);
    try { const got = await api.find(titles, country.trim()); track('jobs_found', { results: got.jobs.length }); setOut({ ...got, titles, country: country.trim() }); } catch (e) { setProblem(lineOf(e)); }
    setBusy(false);
  };
  const keep = async () => {
    if (!out) return;
    setKeeping(true); setProblem(null);
    try { onAlert(await alertsApi.save({ titles: out.titles, country: out.country })); track('alert_saved', { is_new: true }); } catch (e) { setProblem(lineOf(e)); }
    setKeeping(false);
  };
  const kept = !!out && alerts.some((a) => a.country.toLowerCase() === out.country.toLowerCase() && a.titles.join().toLowerCase() === out.titles.join().toLowerCase());
  const quiet = out?.read.filter((s) => !s.ok).map((s) => s.name) ?? [];
  return (
    <>
      <Card>
        <View style={styles.form}>
          <Field label="Role" value={roles} onChangeText={setRoles} onSubmitEditing={find} maxLength={240} placeholder="Like: GTM Engineer, Revenue Operations" hint="Up to three, with commas between them." box={styles.wide} />
          <Field label="Country" value={country} onChangeText={setCountry} onSubmitEditing={find} maxLength={60} placeholder="Any" hint="Where you may work from." box={styles.small} />
        </View>
        <RoleIdeas ideas={ideas} roles={roles} onPick={setRoles} />
        <Row><Button icon="search" disabled={busy || !titles.length || !live} onPress={find}>{busy ? 'Looking.' : 'Find openings'}</Button><T size="sm" tone="soft" style={styles.note}>{live ? 'Mostly remote jobs, from Himalayas and Jobicy. They get the role and the country, never who you are.' : 'Sign in to search the job lists.'}</T></Row>
      </Card>
      {problem && <Warn>{problem}</Warn>}
      <SeePro when={problem} />
      {busy ? <Notice loading shape="rows">Asking the job lists.</Notice> : out && <>
        <Row style={styles.between}>
          <T size="sm" tone="soft" accessibilityLiveRegion="polite">{out.jobs.length} {out.jobs.length === 1 ? 'opening fits' : 'openings fit'}, the closest first.{quiet.length ? ` ${quiet.join(' and ')} did not answer.` : ''}</T>
          {kept ? <Pill icon="check">We keep looking for this</Pill> : <Button quiet icon="bell" disabled={keeping} onPress={keep}>{keeping ? 'Saving.' : 'Tell me about new ones'}</Button>}
        </Row>
        {out.jobs.map((j) => <OpeningCard key={j.url} saved={savedAs(jobs, j)} onSaved={onSaved} onApply={onApply} onPlan={onPlan}
          o={{ key: j.url, title: j.title, company: j.company, place: j.place, url: j.url, when: j.posted && `posted ${dayWords(j.posted)}`, from: j.from, score: j.score, have: j.have, missing: j.missing, matched: j.matched,
            take: async () => ({ job: await api.save({ title: j.title, company: j.company, url: j.url, place: j.place, text: j.text || undefined }), note: '' }) }} />)}
        {!out.jobs.length && <Notice icon="search" title="Nothing fits these words.">Try a shorter role, or leave the country empty.</Notice>}
        <Row gap={6}><T size="xs" tone="soft">Jobs by</T>{out.read.filter((s) => s.ok).map((s) => <T key={s.name} size="xs" accessibilityRole="link" style={styles.link} onPress={() => { Linking.openURL(s.site).catch(() => {}); }}>{s.name}</T>)}</Row>
      </>}
    </>
  );
}

const styles = StyleSheet.create({
  form: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  wide: { flexGrow: 3, flexBasis: 300 },
  small: { flexGrow: 1, flexBasis: 160 },
  note: { flexShrink: 1, flexGrow: 1, flexBasis: 220 },
  between: { justifyContent: 'space-between' },
  link: { textDecorationLine: 'underline' },
});
