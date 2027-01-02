// Import a resume. A file is turned into text in the browser, our own rules read it, then a model more closely when the person wants that,
// and they go through what we understood in five steps. Nothing is saved until they confirm, and one press takes the
// whole import back. A guest goes through the same review, read on their own device; nothing is sent.
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';

import { CloserCard, type Closer } from '@/components/import/closer';
import { Look } from '@/components/import/parts';
import { confirmed, counts, problems, sortsByProject, withoutProjects } from '@/components/import/model';
import { Source } from '@/components/import/source';
import { MAX_TEXT, Start } from '@/components/import/start';
import { Result, StepAdd } from '@/components/import/step-add';
import { StepJobs } from '@/components/import/step-jobs';
import { StepPoints } from '@/components/import/step-points';
import { StepRead } from '@/components/import/step-read';
import { StepRest } from '@/components/import/step-rest';
import { STEPS, Steps } from '@/components/import/steps';
import { Sheet } from '@/components/popover';
import { SeePro } from '@/components/billing/see-pro';
import { Button, Card, Notice, Row, Screen, T, Warn, useWide } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { SAMPLE_RESUME, SAMPLE_SAVED, importApi, readHere, type Import, type Proposal, type Saved } from '@/data/import-api';
import type { Profile } from '@/data/repo';
import { useStore } from '@/data/store';
import { useWork } from '@/data/work';
import { readsAlone, useWriter, write } from '@/data/writer';
import { track } from '@/lib/analytics';
import { messageOf } from '@/lib/api';
import { useLive } from '@/lib/session';

const some = (n: number, one: string, many = `${one}s`) => (n ? `${n.toLocaleString('en')} ${n === 1 ? one : many}` : '');
type Finished = { import?: Import; title: string; lines: string[] };

export default function ImportPage() {
  useWriter();   // asked for here, so that it is known by the time a file is chosen
  const isLive = useLive(), store = useStore(), work = useWork(), router = useRouter();
  const wide = useWide(1120), narrow = useWindowDimensions().width < 640;
  const [p, setP] = useState<Proposal | null>(null), [id, setId] = useState(''), [name, setName] = useState('');
  const [step, setStep] = useState(0), [at, setAt] = useState<{ from: number; to: number } | null>(null), [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState<string | null>(null), [failed, setFailed] = useState<string | null>(null);
  const [done, setDone] = useState<Finished | null>(null), [past, setPast] = useState<Import[]>([]);
  const [byProject, setByProject] = useState(false);
  const [closer, setCloser] = useState<Closer>({ state: 'offer' }), [used, setUsed] = useState(0), [words, setWords] = useState('');
  const top = useRef<ComponentRef<typeof View>>(null);

  const list = useCallback(() => { if (isLive) importApi.list().then(setPast, () => {}); }, [isLive]);
  useEffect(list, [list]);
  const saved = useMemo<Saved>(() => (isLive ? { companies: work.companies, projects: work.projects, skills: work.skills.map((s) => s.name) } : SAMPLE_SAVED), [isLive, work.companies, work.projects, work.skills]);
  const final = useMemo(() => (p && !byProject ? withoutProjects(p) : p), [p, byProject]);
  const body = useMemo(() => (final ? confirmed(final, id, name, store.profile) : null), [final, id, name, store.profile]);

  const show = (next: Proposal) => { setP(next); setByProject(sortsByProject(next)); setStep(0); setAt(null); };
  const readClosely = async (text: string) => {
    setCloser({ state: 'busy' });
    try { const out = await write('resume', { text: text.trim().slice(0, MAX_TEXT) }); show(out.proposal); setUsed(out.credits); setCloser({ state: 'done' }); track('writing_taken', { task: 'resume' }); }
    catch (e) { setCloser({ state: 'failed', why: messageOf(e) }); }
  };
  const read = async (file: string, text: string) => {
    setFailed(null); setBusy('Reading it');
    try {
      const out = isLive ? await importApi.read(file.slice(0, 120), text.trim().slice(0, MAX_TEXT)) : { importId: 'guest', name: file, proposal: await readHere(text, store.profile) };
      show(out.proposal); setId(out.importId); setName(file); setDone(null); setWords(text); setCloser({ state: 'offer' });
      // with the person's yes from before, and room for it in the plan, it goes on by itself
      if (isLive && readsAlone()) readClosely(text);
    } catch (e) { setFailed(messageOf(e)); }
    setBusy(null);
  };
  const go = (n: number) => { setStep(n); setFailed(null); if (Platform.OS === 'web') (top.current as unknown as HTMLElement | null)?.scrollIntoView({ block: 'start' }); };
  const refresh = (profile: Partial<Profile> | null) => { work.reload(); store.reload(); if (profile) store.putProfile(profile as Profile); list(); };
  const save = async () => {
    if (!p || !body) return;
    const n = counts(body, saved.skills);
    const lines = [[some(n.entries, 'entry', 'entries'), some(n.companies, 'company', 'companies'), some(n.projects, 'project'), some(n.skills, 'skill')].filter(Boolean).join(', '), n.profile ? 'Your profile is filled in too.' : ''].filter(Boolean);
    if (!isLive) { setDone({ title: 'That is how it works', lines: [`With an account this would add ${lines[0] || 'your profile'}.`, 'You are looking around as a guest, so nothing was saved or sent.'] }); go(0); return; }
    setBusy('Adding it'); setFailed(null);
    try {
      const out = await importApi.save(body);
      track('resume_applied', { profile: n.profile > 0, companies: n.companies, projects: n.projects, skills: n.skills });
      setDone({ import: out.import, title: 'It is in your log', lines }); refresh(out.profile);
    } catch (e) { setFailed(`${messageOf(e)} You can press Add again: nothing is added twice.`); }
    setBusy(null);
  };
  const undo = async (which: Import) => {
    setBusy('Taking it back'); setFailed(null);
    try {
      const out = await importApi.undo(which.id), r = out.removed;
      setDone({ title: 'The import is taken back', lines: [`Removed: ${[some(r.entries, 'entry', 'entries'), some(r.companies, 'company', 'companies'), some(r.projects, 'project'), some(r.skills, 'skill')].filter(Boolean).join(', ') || 'nothing was left of it'}.`, 'Everything else is as it was.'] });
      setP(null); refresh(out.profile);
    } catch (e) { setFailed(messageOf(e)); }
    setBusy(null);
  };
  const again = () => { setP(null); setDone(null); setFailed(null); };

  if (done) return (
    <Screen title="Import a resume" lede={done.import ? 'Done. You can change any of it like everything else you write.' : ''}>
      <Result title={done.title} lines={done.lines} guest={!isLive} failed={failed} again={again} undoing={!!busy} undo={done.import && !busy ? () => undo(done.import!) : undefined}
        open={done.import ? [{ icon: 'edit-3', label: 'Open your log', go: () => router.navigate('/log') }, { icon: 'layers', label: 'Put entries into projects', go: () => router.navigate('/projects') }, { icon: 'file-text', label: 'Build a resume from it', go: () => router.navigate('/resume') }] : !isLive ? [{ icon: 'arrow-left', label: 'Back to the review', go: () => { setDone(null); setStep(4); } }] : [{ icon: 'edit-3', label: 'Open your log', go: () => router.navigate('/log') }]} />
    </Screen>
  );
  if (!p || !final || !body) return (
    <Screen title="Import a resume" lede="Turn the resume you have into a work log: every point under a job becomes an entry you can use again.">
      <Start busy={busy} failed={failed} guest={!isLive} read={read} sample={isLive ? undefined : () => read('asha-resume.txt', SAMPLE_RESUME)} past={past} undo={undo} />
    </Screen>
  );
  const last = step === STEPS.length - 1, stuck = problems(p).length > 0, empty = !body.profile && !body.jobs.some((j) => !j.savedId) && !body.projects.some((x) => !x.savedId) && !body.skills.length && !body.entries.length;
  const props = { p, change: setP, saved };
  return (
    <Look.Provider value={(from, to) => { if (from !== null) setAt({ from, to: to ?? from }); }}>
      <Screen title="Import a resume" lede={`${name}. Nothing is saved until the last step.`} action={<Row>{!wide && !last && <Button quiet icon="file-text" onPress={() => setSheet(true)}>See the resume</Button>}<Button quiet icon="x" onPress={again}>Start over</Button></Row>}>
        <View ref={top}><Steps at={step} go={go} narrow={narrow} /></View>
        <View style={styles.two}>
          <View style={styles.main}>
            {step === 0 && isLive && <CloserCard closer={closer} used={used} onRead={() => readClosely(words)} />}
            {step === 0 && closer.state !== 'busy' && <StepRead {...props} go={go} />}
            {step === 0 && closer.state === 'busy' && <Notice loading shape="rows">Reading it closely.</Notice>}
            {step === 1 && <StepJobs {...props} />}
            {step === 2 && <StepPoints {...props} byProject={byProject} setByProject={setByProject} />}
            {step === 3 && <StepRest {...props} byProject={byProject} />}
            {last && <StepAdd p={final} body={body} saved={saved} go={go} />}
            {failed && <Warn>{failed}</Warn>}
            <SeePro when={failed} />
            <Card style={styles.foot}>
              {step > 0 ? <Button quiet icon="arrow-left" onPress={() => go(step - 1)}>{STEPS[step - 1]}</Button> : <T size="sm" tone="soft">Step 1 of {STEPS.length}</T>}
              {last ? <Button icon="check" disabled={stuck || empty || !!busy} onPress={save}>{busy ?? 'Add all of this'}</Button> : <Row>{step < STEPS.length - 2 && <Button quiet onPress={() => go(STEPS.length - 1)}>Skip to the end</Button>}<Button iconAfter="arrow-right" onPress={() => go(step + 1)}>{`Next: ${STEPS[step + 1]}`}</Button></Row>}
            </Card>
          </View>
          {wide && !last && <View style={styles.side}><View style={Platform.OS === 'web' ? styles.sticky : undefined}><Source lines={p.lines} at={at} name={name} /></View></View>}
        </View>
        <Sheet open={sheet} onClose={() => setSheet(false)} title={name || 'Your resume'} icon="file-text" width={760}><Source free lines={p.lines} at={at} name={name} /></Sheet>
      </Screen>
    </Look.Provider>
  );
}

const styles = StyleSheet.create({
  two: { flexDirection: 'row', gap: Spacing.three, alignItems: 'stretch' },
  main: { flex: 1, minWidth: 0, gap: Spacing.three },
  side: { width: 400 },
  sticky: { position: 'sticky', top: Spacing.three } as object,
  foot: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center' },
});
