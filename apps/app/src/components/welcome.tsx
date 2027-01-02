// The first run. A new account (no name, no entries) gets four short steps: who you are, a first entry (and what became
// of it), a time to write the next one, and, if you have one, a resume to fill the rest from. Every step can be skipped, and it is
// shown once: this browser remembers that this account has seen it. Never shown to a guest.
import { usePathname, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';

import { Brand, Spacing } from '@/constants/theme';
import { KIND, type Kind } from '@/data/sample';
import { useStore } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';
import { useLive, useSession } from '@/lib/session';

import { Flexa } from './flexa';
import { RemindForm } from './log/remind';
import { startTour } from './tour';
import { Button, Field, Pill, Row, T, Warn } from './ui';

const STEPS = ['name', 'entry', 'habit', 'resume'] as const;
type Step = (typeof STEPS)[number];
const KINDS: Kind[] = ['worked', 'learned', 'challenge'];
/** For the person who does not know what to write: each begins a sentence of theirs. We never finish it. */
const STARTS = ['Finished ', 'Fixed ', 'Helped ', 'Found out ', 'Decided '];
const TITLE: Record<Step, string> = { name: 'Welcome. Who are you?', entry: 'Write your first entry.', habit: 'When will you write the next one?', resume: 'Have a resume already?' };
const keyOf = (id: string) => `fmw-welcomed:${id}`;
const seen = (id: string) => { try { return localStorage.getItem(keyOf(id)) === '1'; } catch { return true; } };
const keep = (id: string) => { try { localStorage.setItem(keyOf(id), '1'); } catch { /* shown again next time */ } };

export function Welcome() {
  const theme = useTheme();
  const router = useRouter();
  const importing = usePathname().startsWith('/import');   // someone reading in a resume is not interrupted
  const live = useLive();
  const { user } = useSession();
  const { profile, entries, loading, failed, saveProfile, add, error } = useStore();
  const [step, setStep] = useState<Step | null>(null);
  const [f, setF] = useState({ name: '', headline: '', targetRole: '', text: '', kind: 'worked' as Kind });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const id = user?.id;
  const isNew = live && Platform.OS === 'web' && !!id && !loading && !failed && !profile.name.trim() && entries.length === 0;
  useEffect(() => {
    if (!isNew || importing || !id || step || seen(id)) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- opens once, when a new account has loaded
    setStep('name'); keep(id); track('welcome_shown');
  }, [isNew, importing, id, step]);
  if (!step) return null;
  const at = STEPS.indexOf(step);
  const set = (patch: Partial<typeof f>) => { setF({ ...f, ...patch }); setProblem(null); };
  const go = (next: Step | null) => { setProblem(null); setStep(next); if (!next) track('welcome_finished'); };
  // at the end, unless they went off to bring in a resume: a short walk past the pages
  const after = () => { go(STEPS[at + 1] ?? null); if (at === STEPS.length - 1) startTour(); };
  const done = async (run: () => Promise<boolean>) => { setBusy(true); const ok = await run(); setBusy(false); if (!ok) return setProblem(error ?? 'That did not save. Try again.'); track('welcome_step_done', { step }); after(); };
  const skipAll = () => { track('welcome_skipped', { at: step }); setStep(null); };
  return (
    <Modal transparent visible animationType="fade" onRequestClose={skipAll}>
      <View style={styles.shade} {...({ dataSet: { shade: '' } } as object)}>
        <ScrollView style={styles.scroll} contentContainerStyle={styles.center}>
          <View accessibilityViewIsModal aria-label="Welcome" {...({ dataSet: { dialog: '' } } as object)} style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.line }]}>
            <Row style={styles.between}>
              <Row gap={6} accessibilityLabel={`Step ${at + 1} of ${STEPS.length}`}>{STEPS.map((s, i) => <View key={s} style={[styles.dot, { backgroundColor: i <= at ? Brand.orange : theme.backgroundSelected }]} />)}<T size="xs" tone="soft">Step {at + 1} of {STEPS.length}</T></Row>
              <Button quiet onPress={skipAll}>Skip all</Button>
            </Row>
            <Row gap={Spacing.three} style={styles.head}>
              <Flexa mood={step === 'entry' ? 'joy' : 'happy'} size={72} />
              <View style={styles.flex}>
                <T size="xl" bold accessibilityRole="header">{TITLE[step]}</T>
                <T size="sm" tone="soft">{step === 'name' ? 'Your name heads every resume. The rest can wait, and you can change all of it later.' : step === 'entry' ? 'One thing you did at work, today or lately. A line is enough. Everything else is built from lines like it.' : step === 'habit' ? 'People stop because they forget, not because it is hard. Pick a moment you already have.' : 'We can read it here in your browser and fill in your companies, projects and skills. You tick what to keep.'}</T>
              </View>
            </Row>
            {step === 'name' && <>
              <Field label="Your name" value={f.name} onChangeText={(name) => set({ name })} maxLength={80} autoFocus onSubmitEditing={() => f.name.trim() && done(() => saveProfile({ name: f.name.trim(), headline: f.headline.trim(), targetRole: f.targetRole.trim() }))} />
              <Field label="What you do now" value={f.headline} onChangeText={(headline) => set({ headline })} maxLength={160} placeholder="Like: Backend engineer at a logistics company" hint="The line under your name." />
              <Field label="The role you want next (optional)" value={f.targetRole} onChangeText={(targetRole) => set({ targetRole })} maxLength={120} placeholder="Like: Staff engineer" hint="Your plan aims at it. Nobody else sees it." />
            </>}
            {step === 'entry' && <>
              <Row gap={6} accessibilityLabel="A way to begin">{STARTS.map((s) => <Pill key={s} onPress={() => { if (!f.text.trim() || STARTS.includes(f.text)) set({ text: s }); }}>{`${s.trim()}...`}</Pill>)}</Row>
              <Row>{KINDS.map((k) => <Pill key={k} dot={KIND[k].color} selected={f.kind === k} onPress={() => set({ kind: k })}>{KIND[k].label}</Pill>)}</Row>
              <Field label="What you did" tall value={f.text} onChangeText={(text) => set({ text })} maxLength={2000} autoFocus placeholder="Like: Fixed the slow report page. It now loads in under a second." hint="Leave out passwords, keys and anything you may not share." />
            </>}
            {step === 'habit' && <>
              {entries.length > 0 && <View style={[styles.made, { backgroundColor: theme.sunken }]}><T size="sm" tone="soft">Kept. This is how it reads on a resume, and it always leads back to today:</T><T>{`•  ${entries[0].text}`}</T></View>}
              <RemindForm />
            </>}
            {problem && <Warn>{problem}</Warn>}
            <Row style={styles.between}>
              <Button quiet onPress={() => { track('welcome_skipped', { at: step }); after(); }} disabled={busy}>{step === 'resume' || step === 'habit' ? 'Not now' : 'Skip this step'}</Button>
              {step === 'name' && <Button iconAfter="arrow-right" disabled={busy || !f.name.trim()} onPress={() => done(() => saveProfile({ name: f.name.trim(), headline: f.headline.trim(), targetRole: f.targetRole.trim() }))}>{busy ? 'Saving.' : 'Save and go on'}</Button>}
              {step === 'entry' && <Button iconAfter="arrow-right" disabled={busy || f.text.trim().length < 3} onPress={() => done(() => add(f.text.trim(), f.kind, []))}>{busy ? 'Saving.' : 'Save my first entry'}</Button>}
              {step === 'habit' && <Button iconAfter="arrow-right" onPress={() => { track('welcome_step_done', { step }); after(); }}>Go on</Button>}
              {step === 'resume' && <Button icon="file-text" onPress={() => { track('welcome_step_done', { step }); go(null); router.navigate('/import'); }}>Import a resume</Button>}
            </Row>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0, gap: 4 },
  shade: { flex: 1, backgroundColor: 'rgba(10,11,14,0.42)' },
  scroll: { flex: 1 },
  center: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.three },
  card: { width: '100%', maxWidth: 520, borderWidth: 1, borderRadius: 22, padding: Spacing.four, gap: Spacing.three },
  between: { justifyContent: 'space-between', gap: Spacing.two },
  head: { flexWrap: 'nowrap', alignItems: 'center' },
  made: { borderRadius: 14, padding: Spacing.three, gap: 6 },
  dot: { width: 22, height: 6, borderRadius: 3 },
});
