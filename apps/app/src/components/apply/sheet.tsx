// Applying for one job: which resume, what goes on the form, then the posting opens. With the extension the form fills itself; without
// it everything is here to copy. We never send it: the person reads the form and presses its button, then tells us.
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Linking, Platform, Share, StyleSheet, View } from 'react-native';

import { Cols, IconButton, Sheet } from '@/components/popover';
import { Select } from '@/components/picker';
import { Button, Card, Done, Label, Notice, Outside, Row, T, Warn } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { canFill, filledRows, fillsAlone, missingFields, packetOf, suggested, useApplying, workNow, type Apply, type PacketFile } from '@/data/apply';
import { useJobs } from '@/data/jobs';
import type { Job } from '@/data/live';
import { useStore } from '@/data/store';
import { lineOf, useLoad } from '@/data/use-load';
import { useWork } from '@/data/work';
import { track } from '@/lib/analytics';
import { config } from '@/lib/config';
import { handOver, takesWork, useExtension, useReport } from '@/lib/extension';
import { useLive, useSession } from '@/lib/session';

import { ApplyDetails } from './details';

const web = Platform.OS === 'web';
async function copy(text: string) { try { if (web) await navigator.clipboard.writeText(text); else await Share.share({ message: text }); return true; } catch { return false; } }
function saveFile(f: PacketFile) {
  const link = document.createElement('a');
  link.href = `data:${f.type};base64,${f.data}`; link.download = f.name;
  document.body.appendChild(link); link.click(); link.remove();
}

function CopyRows({ rows }: { rows: { label: string; value: string }[] }) {
  const [copied, setCopied] = useState(-1);
  return (
    <Card>
      {rows.map((r, i) => (
        <Row key={`${i} ${r.label}`} style={styles.line}>
          <View style={styles.words}><T size="sm" tone="soft">{r.label}</T><T numberOfLines={3}>{r.value}</T></View>
          <IconButton icon={copied === i ? 'check' : 'copy'} label={copied === i ? `${r.label} copied` : `Copy ${r.label}`} onPress={async () => { if (await copy(r.value)) setCopied(i); }} />
        </Row>
      ))}
    </Card>
  );
}

/** `next` is the saved job after this one, for going through them one by one. */
export function ApplySheet({ job, next, onChange, onNext, onClose }: { job: Job; next?: Job; onChange: (job: Job) => void; onNext: (job: Job) => void; onClose: () => void }) {
  const router = useRouter(), api = useApplying(), jobs = useJobs(), live = useLive(), { profile } = useStore(), { companies } = useWork(), email = useSession().user?.email ?? '', ext = useExtension(), installed = ext === 'yes', report = useReport();
  const { data, setData, error, reload } = useLoad(async () => { const [apply, resumes, pdfs] = await Promise.all([api.read(), api.resumes(), api.pdfs().catch(() => [])]); return { apply, resumes, pdfs }; });
  const [step, setStep] = useState<'ready' | 'edit' | 'away' | 'sent'>('ready');
  const [picked, setPicked] = useState<string | null>(null);   // a resume's id, or "pdf:" and a file's
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [filled, setFilled] = useState(false);   // the extension took it
  const guard = async (run: () => Promise<void>) => { setBusy(true); setProblem(null); try { await run(); } catch (e) { setProblem(lineOf(e)); } setBusy(false); };

  if (!data) return <Sheet open onClose={onClose} title={`Apply: ${job.title}`} icon="send" width={920}><View style={styles.panel}><Notice loading={!error} error={error} onRetry={reload}>Getting your details ready.</Notice></View></Sheet>;
  const { apply, resumes, pdfs } = data, details: Apply = apply ?? suggested(profile, email);
  const using = picked ?? (resumes.some((r) => r.id === job.resumeId) ? job.resumeId! : resumes[0]?.id ?? '');
  const pdf = pdfs.find((p) => `pdf:${p.id}` === using);
  const fills = installed && live && canFill(job.url);   // a guest's made-up person is never put on a company's form
  const fileNow = async () => (pdf ? api.file({ pdf }) : using ? api.file({ resumeId: using }) : null);
  const editing = step === 'edit' || (!apply && step === 'ready');

  const start = () => {
    // opened inside the press, or the browser stops it as a pop-up
    if (!fills && job.url) { if (web) window.open(job.url, '_blank', 'noopener,noreferrer'); else Linking.openURL(job.url).catch(() => {}); }
    return guard(async () => {
      if (using && !pdf && using !== job.resumeId) onChange(await jobs.save({ id: job.id, resumeId: using }));
      const took = fills && (await handOver(packetOf(job, details, await fileNow(), takesWork() ? workNow(companies) : {})));
      setFilled(took);
      if (fills && !took) setProblem('The extension did not take it. Open the posting and copy your details from here.');
      track('apply_started', { with: took ? 'extension' : 'copy', file: pdf ? 'pdf' : using ? 'word' : 'none' });
      setStep('away');
    });
  };
  const sent = (yes: boolean) => guard(async () => {
    if (yes) onChange(await jobs.save({ id: job.id, status: 'applied' }));
    track('apply_answered', { sent: yes });
    if (yes) setStep('sent'); else onClose();
  });
  const download = () => guard(async () => { const f = await fileNow(); if (f) saveFile(f); });
  const missing = missingFields(details), rows = filledRows(details);
  const where = [job.company, job.place].filter(Boolean).join(' · ');

  return (
    <Sheet open onClose={onClose} title={`Apply: ${job.title}`} icon="send" width={920} foot={!editing && step === 'ready' ? <Row><Button icon="send" onPress={start} disabled={busy}>{busy ? 'Opening.' : 'Apply'}</Button></Row> : undefined}>
      <View style={styles.panel}>
        {problem && <Warn>{problem}</Warn>}
        {editing ? <ApplyDetails start={details} fresh={!apply} saveLabel={apply ? 'Save' : 'Save and go on'} onSaved={(a) => { setData({ ...data, apply: a }); setStep('ready'); }} onCancel={apply ? () => setStep('ready') : onClose} />
          : step === 'ready' ? <Cols sideWidth={400} side={<>
            <Row style={styles.between}><Label>What goes on the form</Label><Button quiet icon="edit-2" onPress={() => setStep('edit')}>Change</Button></Row>
            <Card>{rows.map((r, i) => <View key={`${i} ${r.label}`} style={styles.pair}><T size="sm" tone="soft" style={styles.name}>{r.label}</T><T size="sm" style={styles.value} numberOfLines={2}>{r.value}</T></View>)}{!rows.length && <T size="sm" tone="soft">Nothing yet.</T>}</Card>
            {missing.length > 0 && <T size="sm" tone="soft">Not filled in: {missing.join(', ')}.</T>}
          </>}>
            {where !== '' && <T tone="soft">{where}</T>}
            <Select label="Resume" icon="file-text" value={using} onChange={setPicked} none="No resume" empty="You have no resume here yet."
              options={[...resumes.map((r) => ({ id: r.id, label: r.name, note: 'Sent as a Word file' })), ...pdfs.map((p) => ({ id: `pdf:${p.id}`, label: p.name, note: 'PDF from your documents' }))]} />
            <Row><Button quiet icon="scissors" onPress={() => { onClose(); router.navigate({ pathname: '/tailor', params: { job: job.id } }); }}>{resumes.some((r) => r.id === job.resumeId) ? 'Tailor it again' : 'Tailor one for this job'}</Button></Row>
            {!job.url && <Warn>This job has no link. Your details will be here to copy.</Warn>}
            <T size="sm" tone="soft">{fills ? (fillsAlone(job.url) ? 'We open the form and fill it in. You read it and send it yourself.' : 'We open the page. Go to its form, press the Flexmywork button at the top right of your browser, then Fill in this page. You send it yourself.') : job.url ? 'We open the posting, and everything is here to copy. You send it yourself.' : 'You send it yourself, where you found the job.'}</T>
            {ext === 'old' && live && <Warn>Your browser extension is an old version and misses many forms. Open chrome://extensions, press the round arrow on Flexmywork Apply, then reload this page.</Warn>}
            {web && ext === 'no' && live && <Row><Outside href={config.extension}>Have forms filled in for you</Outside></Row>}
          </Cols>
          : step === 'away' ? <Cols sideWidth={400} side={<><Label>To copy</Label>{rows.length ? <CopyRows rows={rows} /> : <T size="sm" tone="soft">Nothing saved yet.</T>}</>}>
            <Card><T bold>Did you send it?</T><T size="sm" tone="soft">{!filled ? 'Fill in the form with what is below, then send it there.' : report?.state === 'filled' ? `${report.filled} ${report.filled === 1 ? 'field is' : 'fields are'} filled in${report.left ? `, ${report.left} left for you` : ''}. Check every line, then send it there.` : 'The form is open in a new tab. Check every line, then send it there.'}</T>
              <Row><Button icon="check" onPress={() => sent(true)} disabled={busy}>Yes, I sent it</Button><Button quiet onPress={() => sent(false)} disabled={busy}>Not yet</Button></Row></Card>
            {filled && (report ? report.state === 'press' : !fillsAlone(job.url)) && <Warn>This company has a page of its own, so it waits for you. Go to its form, press the Flexmywork button at the top right of your browser (it may be behind the puzzle piece), then Fill in this page.</Warn>}
            <Row>{job.url !== '' && <Outside href={job.url}>Open the posting</Outside>}{web && using !== '' && <Button quiet icon="download" onPress={download} disabled={busy}>{pdf ? 'Resume as PDF' : 'Resume as Word'}</Button>}</Row>
            {web && using !== '' && !pdf && <T size="sm" tone="soft">If they only take a PDF, open the resume, print it and choose Save as PDF.</T>}
          </Cols> : <>
            <Done>Marked as applied today. Good luck.</Done>
            {next ? <Card><T size="sm" tone="soft">Next in your saved jobs</T><T bold>{next.title}</T><T size="sm" tone="soft">{[next.company, next.place].filter(Boolean).join(' · ')}</T><Row><Button icon="arrow-right" onPress={() => onNext(next)}>Apply to the next one</Button></Row></Card> : <T tone="soft">You have no other saved jobs waiting.</T>}
            <Row><Button quiet onPress={onClose}>Close</Button></Row>
          </>}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  panel: { gap: Spacing.three, padding: Spacing.three + 4 },
  words: { flex: 1, minWidth: 0, gap: 1 },
  line: { flexWrap: 'nowrap', justifyContent: 'space-between' },
  between: { justifyContent: 'space-between' },
  pair: { flexDirection: 'row', gap: Spacing.two, flexWrap: 'wrap' },
  name: { width: 150 },
  value: { flex: 1, minWidth: 160 },
});
