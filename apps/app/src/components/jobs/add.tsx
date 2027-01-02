// The one way in: find openings (a company or just a role), add a job by its link, or type it. One panel, three short forms.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FormBar, formStyles, listOf } from '@/components/forms';
import { PlaceField } from '@/components/place-field';
import { Sheet } from '@/components/popover';
import { Button, Field, Row, Segmented, T, Warn } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useJobs } from '@/data/jobs';
import type { Job, Page } from '@/data/live';
import { useMore, type Watch } from '@/data/more';
import { lineOf } from '@/data/use-load';
import { track } from '@/lib/analytics';

const WAYS = ['Follow a company', 'By link', 'Type it'] as const;
export type Way = (typeof WAYS)[number];

export function CompanyForm({ start, role, onSaved, onCancel }: { start?: Watch; role: string; onSaved: (w: Watch, said: string) => void; onCancel: () => void }) {
  const more = useMore();
  const [f, setF] = useState({ company: start?.company ?? '', url: start?.url ?? '', titles: start?.titles.join(', ') ?? '', keywords: start?.keywords.join(', ') ?? '', exclude: start?.exclude?.join(', ') ?? '', place: start?.place ?? '' });
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const set = (patch: Partial<typeof f>) => setF({ ...f, ...patch });
  const save = async () => {
    const typed = f.url.trim(), url = !typed || /^https?:\/\//i.test(typed) ? typed.replace(/^http:/i, 'https:') : `https://${typed}`;
    if (!f.company.trim()) return setProblem('Name the company.');
    setSaving(true); setProblem(null);
    try {
      let watch = await more.saveWatch({ id: start?.id, company: f.company.trim(), url, titles: listOf(f.titles).slice(0, 10), keywords: listOf(f.keywords).slice(0, 20), exclude: listOf(f.exclude).slice(0, 10), place: f.place.trim() }), said = `${watch.company} is saved.`;
      track('watch_saved', { is_new: !start, with_link: !!watch.url });
      if (watch.url && !watch.lastChecked) try { const out = await more.checkWatch(watch.id); watch = out.watch; said = out.message; track('watch_checked', { result: out.result, matches: out.matches, fresh: out.fresh.length }); } catch (e) { said = `${watch.company} is saved. ${lineOf(e)}`; }
      onSaved(watch, said);
    } catch (e) { setProblem(lineOf(e)); setSaving(false); }
  };
  return (
    <View style={styles.form}>
      <Field label="Company" value={f.company} onChangeText={(company) => set({ company })} maxLength={120} autoFocus />
      <Field label="Its website or careers page" value={f.url} onChangeText={(url) => set({ url })} maxLength={300} autoCapitalize="none" placeholder="company.com/careers" hint="From the front page we look for its careers page ourselves." />
      <Field label="Titles you want, with commas" value={f.titles} onChangeText={(titles) => set({ titles })} placeholder={role || 'Backend engineer, Platform engineer'} hint={role ? `Leave it empty and we use "${role}", from your profile.` : 'Leave it empty and we use the role on your profile.'} />
      <View style={formStyles.grid}>
        <Field label="Words the job should hold" value={f.keywords} onChangeText={(keywords) => set({ keywords })} autoCapitalize="none" placeholder="payments, python" box={formStyles.half} />
        <Field label="Leave out titles with" value={f.exclude} onChangeText={(exclude) => set({ exclude })} autoCapitalize="none" placeholder="intern, manager" box={formStyles.half} />
      </View>
      <PlaceField remote many label="Place" value={f.place} onChange={(place) => set({ place })} maxLength={120} placeholder="Pune, Remote" hint="Openings that name another place are left out." />
      <FormBar onSave={save} onCancel={onCancel} saving={saving} problem={problem} saveLabel={start ? 'Save' : 'Follow and look now'} />
    </View>
  );
}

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
      <Field label="Job title" value={f.title} onChangeText={(title) => set({ title })} maxLength={160} autoFocus={!page} />
      <View style={formStyles.grid}>
        <Field label="Company" value={f.company} onChangeText={(company) => set({ company })} maxLength={120} box={formStyles.half} />
        <PlaceField remote label="Place" value={f.place} onChange={(place) => set({ place })} maxLength={120} box={formStyles.half} />
      </View>
      {!page && <Field label="Link" value={f.url} onChangeText={(url) => set({ url })} maxLength={300} autoCapitalize="none" placeholder="Optional" />}
      <Field label="The job description" tall value={f.text} onChangeText={(text) => set({ text })} maxLength={12000} placeholder="Paste it here. We compare it with your log and prepare you from it." />
      <FormBar onSave={save} onCancel={onCancel} saving={saving} problem={problem} saveLabel="Save the job" />
    </View>
  );
}

export function AddJob({ way: start, link: given = '', role, onClose, onWatch, onJob }: { way: Way; /** Filled in, not read yet: the browser extension's "Save this job". */ link?: string; role: string; onClose: () => void; onWatch: (w: Watch, said: string) => void; onJob: (job: Job) => void }) {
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
  return (
    <Sheet open onClose={onClose} title="Add a job or a company" icon="plus" width={560}>
      <View style={styles.sheet}>
        <Segmented options={WAYS} value={way} onChange={(w) => { setWay(w); setProblem(null); }} />
        {way === 'Follow a company' && <><T size="sm" tone="soft">We read its openings, keep only those that fit you, and tell you when a new one appears.</T><CompanyForm role={role} onSaved={onWatch} onCancel={onClose} /></>}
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

const styles = StyleSheet.create({ form: { gap: Spacing.three }, sheet: { gap: Spacing.three, padding: Spacing.three + 4 } });
