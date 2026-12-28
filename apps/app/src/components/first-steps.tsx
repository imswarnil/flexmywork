// "Your first week": the few things that make the log worth keeping, on Home until they are done or put away. Each is counted
// from what is saved, and each leads to where it is done.
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import type { Glance } from '@/data/glance';
import { resumeApi } from '@/data/resume-api';
import { dated } from '@/data/span';
import { useStore } from '@/data/store';
import { useLoad } from '@/data/use-load';
import { useWork } from '@/data/work';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';
import { hasReminder, isAway, putAway } from '@/lib/first-steps';
import { useLive } from '@/lib/session';

import { Icon } from './icon';
import { RemindForm } from './log/remind';
import { Sheet } from './popover';
import { Button, Panel, Progress, T } from './ui';

const GOAL = 5;
type Step = { id: string; what: string; why: string; done: boolean; go: Href | 'remind' };
/** What is left, or null while it is not known, for a guest, and once it was put away. */
export function useFirstSteps(glance: Glance | null) {
  const live = useLive(), { entries, loading, askCompose } = useStore(), work = useWork();
  const [away, setAway] = useState(isAway), [rang, setRang] = useState(hasReminder);
  const resumes = useLoad(() => (live && !away ? resumeApi.list() : Promise.resolve([])));
  if (!live || away || loading || work.loading || !glance || !resumes.data) return null;
  const days = new Set(dated(entries).map((e) => e.daysAgo)).size, n = dated(entries).length;
  const steps: Step[] = [
    { id: 'entry', what: 'Write your first entry', why: 'One line on something you did. The box is right here.', done: n > 0, go: '/log' },
    { id: 'resume-in', what: 'Bring in what you have done', why: 'From a resume you already have, or add a company by hand.', done: work.companies.length > 0, go: '/import' },
    { id: 'reminder', what: 'Pick a time to write', why: 'A reminder in your own calendar.', done: rang || days >= 4, go: 'remind' },
    { id: 'five', what: `Write ${GOAL} entries`, why: n ? `${Math.min(n, GOAL)} of ${GOAL} so far. After these, your log starts to answer questions.` : 'After these, your log starts to answer questions.', done: n >= GOAL, go: '/log' },
    { id: 'resume', what: 'Make a resume from it', why: 'Every line leads back to what you wrote.', done: resumes.data.length > 0, go: '/resume' },
    { id: 'job', what: 'Save a job you would like', why: 'See which parts of it your log already shows.', done: glance.saved + glance.applied + glance.interview + glance.offer > 0, go: { pathname: '/jobs', params: { add: 'link' } } },
  ];
  const left = steps.filter((s) => !s.done);
  return left.length ? { steps, left, askCompose, rang: () => setRang(true), close: () => { putAway(); setAway(true); track('first_steps', { action: 'away' }); } } : null;
}

export function FirstSteps({ state }: { state: NonNullable<ReturnType<typeof useFirstSteps>> }) {
  const theme = useTheme(), router = useRouter(), [remind, setRemind] = useState(false);
  const { steps, left } = state, now = left[0].id;
  const go = (s: Step) => { track('first_steps', { action: 'opened' }); if (s.go === 'remind') setRemind(true); else if (s.go === '/log') state.askCompose(); if (s.go !== 'remind') router.navigate(s.go); };
  return (
    <Panel icon="flag" title="Your first week" note={`${steps.length - left.length} of ${steps.length} done`} action={<Button quiet onPress={state.close}>Put away</Button>}>
      <Progress value={(steps.length - left.length) / steps.length} />
      <View>
        {steps.map((s) => (
          <Pressable key={s.id} disabled={s.done} onPress={() => go(s)} accessibilityRole="button" accessibilityLabel={`${s.what}: ${s.done ? 'done' : 'to do'}`}
            style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.step, (s.id === now || hovered) && !s.done && { backgroundColor: theme.hover }]}>
            <Icon name={s.done ? 'check-circle' : 'circle'} size={18} color={s.done ? '#1fa59c' : theme.textSecondary} />
            <View style={styles.words}><T size="sm" bold={!s.done} tone={s.done ? 'soft' : 'text'}>{s.what}</T>{s.id === now && <T size="sm" tone="soft">{s.why}</T>}</View>
            {!s.done && <Icon name="chevron-right" size={16} color={theme.faint} />}
          </Pressable>
        ))}
      </View>
      {remind && <Sheet open onClose={() => { setRemind(false); if (hasReminder()) state.rang(); }} title="A reminder to write" icon="clock" width={520}><View style={styles.panel}><RemindForm /></View></Sheet>}
    </Panel>
  );
}
const styles = StyleSheet.create({
  step: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 2, paddingVertical: 9, paddingHorizontal: Spacing.two, marginHorizontal: -Spacing.two, borderRadius: 10 },
  words: { flex: 1, minWidth: 0 }, panel: { padding: Spacing.three + 4 },
});
