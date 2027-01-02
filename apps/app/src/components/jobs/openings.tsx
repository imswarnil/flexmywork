// Every opening that fits you in one list, from your alerts and from the companies you follow: the new ones first, then the best fit.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Select } from '@/components/picker';
import { Button, Field, Notice, Row, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useAlerts, type Alert } from '@/data/alerts';
import { saveOpening, useJobs } from '@/data/jobs';
import type { Job } from '@/data/live';
import type { Watch } from '@/data/more';

import { dayWords, isFresh, OpeningCard, savedAs, type Opening } from './opening';

const same = (o: { title: string; company: string }) => `${o.title}\n${o.company}`.toLowerCase();
/** The openings of these companies and alerts, each once. */
export function useOpenings(watches: Watch[], alerts: Alert[]): Opening[] {
  const jobs = useJobs(), api = useAlerts(), seen = new Set<string>();
  const all: Opening[] = [
    ...watches.flatMap((w) => w.findings.filter((f) => f.match).map((f): Opening => ({ key: `${w.id} ${f.title}`, title: f.title, company: w.company, icon: w.icon, place: f.place, url: f.url, when: `seen ${dayWords(f.firstSeen)}`, fresh: isFresh(f), score: f.score, have: f.have ?? [], missing: f.missing ?? [], matched: f.matched,
      take: () => saveOpening(jobs, { title: f.title, company: w.company, url: f.url, place: f.place }) }))),
    ...alerts.flatMap((a) => a.findings.map((f): Opening => ({ key: `${a.id} ${f.url}`, title: f.title, company: f.company, place: f.place, url: f.url, when: f.posted ? `posted ${dayWords(f.posted)}` : `seen ${dayWords(f.firstSeen)}`, from: f.from, fresh: isFresh(f), score: f.score, have: f.have, missing: f.missing, matched: f.matched,
      take: async () => ({ job: await api.take(a, f), note: '' }) }))),
  ];
  return all.filter((o) => !seen.has(same(o)) && !!seen.add(same(o))).sort((a, b) => Number(b.fresh) - Number(a.fresh) || b.score - a.score);
}

type Props = { all: Opening[]; jobs: Job[]; /** What was looked at, in words. */ looked: string; onSaved: (job: Job, note: string) => void; onApply: (id: string) => void; onPlan: (job: Job) => void; onSearch: () => void };
export function Openings({ all, jobs, looked, onSaved, onApply, onPlan, onSearch }: Props) {
  const [company, setCompany] = useState(''), [words, setWords] = useState(''), [most, setMost] = useState(15);
  const wanted = words.trim().toLowerCase().split(/\s+/).filter(Boolean), names = [...new Set(all.map((o) => o.company))].sort((a, b) => a.localeCompare(b));
  const shown = all.filter((o) => (!company || o.company === company) && wanted.every((x) => [o.title, o.company, o.place, ...o.have, ...o.missing].join(' ').toLowerCase().includes(x)));
  if (!all.length) return <Notice icon="search" title="Nothing fits right now." action={<Button quiet icon="search" onPress={onSearch}>Search another role</Button>}>{looked} We look again when you open the app, and tell you when something new appears.</Notice>;
  return (
    <>
      {all.length > 4 && <View style={styles.filters}>
        <Field accessibilityLabel="Search the openings" placeholder="Search a title, place or skill" value={words} onChangeText={setWords} box={styles.search} />
        {names.length > 1 && <View style={styles.pick}><Select label="Company" none="Every company" value={company} onChange={setCompany} options={names.map((n) => ({ id: n, label: n, note: `${all.filter((o) => o.company === n).length} that fit` }))} /></View>}
      </View>}
      <T size="sm" tone="soft" accessibilityLiveRegion="polite">{shown.length} {shown.length === 1 ? 'opening fits' : 'openings fit'} you, the new ones first.</T>
      {shown.slice(0, most).map((o) => <OpeningCard key={o.key} o={o} saved={savedAs(jobs, o)} onSaved={onSaved} onApply={onApply} onPlan={onPlan} />)}
      {shown.length > most && <Row><Button quiet onPress={() => setMost(most + 15)}>Show more</Button></Row>}
      {!shown.length && <Notice>Nothing matches that search.</Notice>}
    </>
  );
}

const styles = StyleSheet.create({
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three, alignItems: 'flex-end', zIndex: 2 },
  search: { flexGrow: 1, flexBasis: 260 },
  pick: { flexGrow: 0, flexBasis: 240 },
});
