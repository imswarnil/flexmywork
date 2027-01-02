// One opening, wherever it was found: what it is, what it asks for against the log, and what to do with it: a resume for it, apply, a plan.
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { CompanyMark } from '@/components/marks';
import { Drop, MenuItem } from '@/components/popover';
import { Button, Card, Outside, Pill, Row, T, Warn } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import type { Job } from '@/data/live';
import { lineOf } from '@/data/use-load';
import { track } from '@/lib/analytics';

import { JobSkills } from './skills';

const DAY = 86400000;
/** First seen in the last few days. */
export const isFresh = (f: { firstSeen: string }) => Date.now() - Date.parse(f.firstSeen) < 4 * DAY;
export const dayWords = (d: string) => (d ? new Date(`${d.slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '');

export type Opening = {
  key: string; title: string; company: string; icon?: string; place?: string; url: string; /** "posted 3 Jan", "seen 2 Jan". */ when?: string; /** The list or page it came from: those lists ask for it to be shown. */ from?: string;
  fresh?: boolean; score: number; have: string[]; missing: string[]; matched: string[];
  /** Saves it to the applications. `note` is a line to show, when its page could not be read. */ take: () => Promise<{ job: Job; note: string }>;
};
/** The saved job that is this opening, if there is one. */
export const savedAs = (jobs: Job[], o: { title: string; company: string; url: string }) => jobs.find((j) => (o.url && j.url === o.url) || (j.title === o.title && j.company === o.company));

type Props = { o: Opening; saved?: Job; onSaved: (job: Job, note: string) => void; onApply: (id: string) => void; /** Makes a plan for it. It is saved first, so that the plan has its posting to read. */ onPlan?: (job: Job) => void; /** On a company's own page its name is known. */ bare?: boolean };
export function OpeningCard({ o, saved, onSaved, onApply, onPlan, bare }: Props) {
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState<string | null>(null);
  const router = useRouter();
  /** What follows needs it saved: applying, so that it is in the applications, and a resume or a plan, which read the posting. */
  const withJob = async (then?: (job: Job) => void) => {
    if (saved) { then?.(saved); return; }
    setBusy(true); setProblem(null);
    try { const { job, note } = await o.take(); track('job_saved'); onSaved(job, note); then?.(job); } catch (e) { setProblem(lineOf(e)); }
    setBusy(false);
  };
  return (
    <Card>
      <View style={styles.row}>
        <CompanyMark name={o.company} icon={o.icon} size={38} />
        <View style={styles.words}>
          <Row gap={6}><T bold style={styles.shrink}>{o.title}</T>{o.fresh && <Pill dot={Brand.orange}>New</Pill>}</Row>
          <T size="sm" tone="soft">{[!bare && o.company, o.place, o.when, o.from && `from ${o.from}`].filter(Boolean).join(' · ')}</T>
        </View>
        <Row style={styles.end}>
          {o.url !== '' && <Outside href={o.url}>Open</Outside>}
          {saved ? <Pill icon="check">In your applications</Pill> : <Button quiet icon="bookmark" label={`Save ${o.title}`} onPress={() => withJob()} disabled={busy}>{busy ? 'Saving.' : 'Save'}</Button>}
          <Button quiet icon="scissors" label={`Tailor a resume for ${o.title}`} onPress={() => withJob((job) => router.navigate({ pathname: '/tailor', params: { job: job.id } }))} disabled={busy}>Tailor resume</Button>
          {(!saved || saved.status === 'saved') && <Button icon="send" label={`Apply for ${o.title}`} onPress={() => withJob((job) => onApply(job.id))} disabled={busy}>Apply</Button>}
          {onPlan && <Drop bare label={<View style={styles.dots}><Icon name="more-horizontal" size={18} tone="soft" /></View>} hint={`More for ${o.title}`} width={210} menu={(close) => <MenuItem icon="map" onPress={() => { close(); withJob(onPlan); }}>Make a plan for it</MenuItem>} />}
        </Row>
      </View>
      <JobSkills have={o.have} missing={o.missing} reason={{ kind: 'self', label: `${o.title}, ${o.company}` }} most={5} />
      {!(o.have.length || o.missing.length) && o.matched.length > 0 && <T size="sm" tone="soft">Fits by: {o.matched.join(', ')}. Save it and we compare its text with your log.</T>}
      {problem && <Warn>{problem}</Warn>}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.three },
  words: { flexGrow: 1, flexShrink: 1, flexBasis: 220, gap: 2 },
  shrink: { flexShrink: 1 },
  end: { marginLeft: 'auto', flexShrink: 1 },
  dots: { width: 32, height: 36, alignItems: 'center', justifyContent: 'center' },
});
