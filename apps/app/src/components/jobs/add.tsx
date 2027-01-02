// Adding one job: by its link, which we read, or typed. A company to follow has a window of its own (dream/add.tsx).
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FormBar } from '@/components/forms';
import { PlaceField } from '@/components/place-field';
import { Cols, Sheet } from '@/components/popover';
import { Button, Field, Row, Segmented, Warn } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useJobs } from '@/data/jobs';
import type { Job, Page } from '@/data/live';
import { lineOf } from '@/data/use-load';
import { track } from '@/lib/analytics';

const WAYS = ['By link', 'Type it'] as const;
export type Way = (typeof WAYS)[number];

function JobForm({ page, link, onSaved, onCancel }: { page?: Page; link?: string; onSaved: (job: Job) => void; onCancel: () => void }) {
  const jobs = useJobs();
  const thin = !!page && page.text.trim().length < 200;
  const [f, setF] = useState({ title: page?.job?.title || page?.title || '', company: page?.job?.company || page?.site || '', place: page?.job?.place ?? '', url: page?.url ?? link ?? '', text: page && !thin ? page.text : '' });
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const set = (patch: Partial<typeof f>) => setF({ ...f, ...patch });
  const save = async () => {
    if (!f.title.trim()) return setProblem('The job needs a title.');
    setSaving(true); setProblem(null);
    const url = f.url.trim();
    try { const job = await jobs.save({ title: f.title.trim(), company: f.company.trim(), place: f.place.trim(), url: url && !/^https?:\/\//i.test(url) ? `https://${url}` : url || undefined, text: f.text.trim().slice(0, 12000) || undefined, requirements: page?.job?.requirements }); track('job_saved'); onSaved(job); }
    catch (e) { setProblem(lineOf(e)); setSaving(false); }
  };
  return (
    <View style={styles.form}>
      {page && !page.job && !thin && <Warn>This page does not look like a job posting. Check the title before you save.</Warn>}
      {thin && <Warn>The page came back nearly empty. Some job boards need a sign-in. Paste the text below.</Warn>}
      <Cols sideWidth={430} side={<Field label="The job description" tall style={styles.text} value={f.text} onChangeText={(text) => set({ text })} maxLength={12000} placeholder="Paste it here. We compare it with your log and prepare you from it." />}>
        <Field label="Job title" value={f.title} onChangeText={(title) => set({ title })} maxLength={160} autoFocus={!page} />
        <Field label="Company" value={f.company} onChangeText={(company) => set({ company })} maxLength={120} />
        <PlaceField remote label="Place" value={f.place} onChange={(place) => set({ place })} maxLength={120} />
        {!page && <Field label="Link" value={f.url} onChangeText={(url) => set({ url })} maxLength={300} autoCapitalize="none" placeholder="Optional" />}
      </Cols>
      <FormBar onSave={save} onCancel={onCancel} saving={saving} problem={problem} saveLabel="Save the job" />
    </View>
  );
}

export function AddJob({ way: start, link: given = '', onClose, onJob }: { way: Way; /** Filled in, not read yet: the browser extension's "Save this job". */ link?: string; onClose: () => void; onJob: (job: Job) => void }) {
  const jobs = useJobs();
  const [way, setWay] = useState<Way>(start);
  const [link, setLink] = useState(given);
  const [page, setPage] = useState<Page | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const read = async () => {
    const typed = link.trim();
    if (!typed) return setProblem('Paste the link first.');
    setBusy(true); setProblem(null);
    try { setPage(await jobs.read(/^https?:\/\//i.test(typed) ? typed.replace(/^http:/i, 'https:') : `https://${typed}`)); track('job_link_read', { ok: true }); }
    catch (e) { setProblem(lineOf(e)); track('job_link_read', { ok: false }); }
    setBusy(false);
  };
  const form = way === 'Type it' || !!page;
  return (
    <Sheet open onClose={onClose} title="Add a job" icon="plus" width={form ? 880 : 620}>
      <View style={styles.sheet}>
        <Segmented options={WAYS} value={way} onChange={(w) => { setWay(w); setProblem(null); }} />
        {way === 'By link' && (page ? <JobForm key={page.url} page={page} onSaved={onJob} onCancel={() => setPage(null)} /> : <>
          <Field label="Link to the job" value={link} onChangeText={(t) => { setLink(t); setProblem(null); }} onSubmitEditing={read} autoCapitalize="none" autoFocus placeholder="https://" hint="We read that one public page. Pages behind a sign-in cannot be read." />
          {problem && <Warn>{problem}</Warn>}
          <Row><Button onPress={read} disabled={busy}>{busy ? 'Reading.' : 'Read the job'}</Button><Button quiet onPress={() => setWay('Type it')}>Paste the text instead</Button></Row>
        </>)}
        {way === 'Type it' && <JobForm link={link.trim()} onSaved={onJob} onCancel={onClose} />}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({ form: { gap: Spacing.three }, text: { minHeight: 250 }, sheet: { gap: Spacing.three, padding: Spacing.three + 4 } });
