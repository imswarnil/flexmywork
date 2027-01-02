// A plan before it is kept: what it is made from, its parts and steps, each with a tick to leave it out, and one press to have it
// fitted to the person's own entries. Nothing is saved until "Start this plan".
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { SeePro } from '@/components/billing/see-pro';
import { dateLabel } from '@/components/date-field';
import { Flexa } from '@/components/flexa';
import { FormBar } from '@/components/forms';
import { Icon } from '@/components/icon';
import { Button, Card, Label, Row, T, Tick, Warn } from '@/components/ui';
import { FirstTime, Spent, useWriting } from '@/components/writer/improve';
import { Spacing } from '@/constants/theme';
import { usePlans, type Ask, type Basis, type Draft } from '@/data/journey';
import type { GoalDraft } from '@/data/next';
import { lineOf } from '@/data/use-load';
import { saidYes, useWriter } from '@/data/writer';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';

export type Made = { draft: Draft; basis: Basis };
type Props = { made: Made; /** What it was asked with: the same goes to the one that fits it. */ ask: Ask; onMade: (m: Made) => void; /** What the plan belongs to. */ link?: Pick<GoalDraft, 'jobId' | 'watchId'>; onDone: (id: string) => void; onCancel: () => void; children?: ReactNode };
export function Review({ made, ask, onMade, link, onDone, onCancel, children }: Props) {
  const theme = useTheme(), plans = usePlans(), writer = useWriter(), mine = useWriting('roadmap');
  const [off, setOff] = useState<number[]>([]), [busy, setBusy] = useState(false), [problem, setProblem] = useState<string | null>(null);
  const [okay, setOkay] = useState(saidYes), [first, setFirst] = useState(false), [fitted, setFitted] = useState(false);
  const { draft, basis } = made;
  const fit = async () => {
    const got = await mine.run(ask);
    if (got) { onMade({ draft: got.draft, basis: got.basis }); setOff([]); setFitted(true); track('writing_taken', { task: 'roadmap' }); }
  };
  const save = async () => {
    setBusy(true); setProblem(null);
    const steps = draft.steps.filter((_, i) => !off.includes(i));
    try {
      const g = await plans.save({ ...draft, ...link, steps });
      track('goal_saved', { is_new: true, steps: steps.length, with_date: true, linked: link?.jobId ? 'job' : link?.watchId ? 'watch' : 'none' });
      onDone(g.id);
    } catch (e) { setProblem(lineOf(e)); setBusy(false); }
  };
  return (
    <Card>
      <Label>Your plan, before you start it</Label>
      <T size="xl" bold accessibilityRole="header">{draft.title}</T>
      <T tone="soft">{draft.steps.length - off.length} steps up to {dateLabel(draft.target)}. Untick what is not for you. You can change words, days and order later.</T>
      {children}
      <View style={[styles.basis, { backgroundColor: theme.backgroundSelected }]}>
        <Icon name="info" size={15} tone="soft" />
        <T size="sm" tone="soft" style={styles.flex}>
          Made from {basis.entries} log {basis.entries === 1 ? 'entry' : 'entries'}{ask.jobId ? ' and this posting' : <>, {basis.jobs} saved {basis.jobs === 1 ? 'job' : 'jobs'} and {basis.openings} {basis.openings === 1 ? 'opening' : 'openings'} that fit you</>}.
          {draft.skills.length > 0 ? ` In ${draft.hours} hours a week we planned ${draft.skills.length} ${draft.skills.length === 1 ? 'skill' : 'skills'}, counting about ${basis.hoursASkill} hours for each.` : ''}
          {basis.later.length > 0 ? ` For later: ${basis.later.join(', ')}.` : ''}
          {!ask.jobId && basis.jobs + basis.openings === 0 ? ' Save a few real postings first and we can name the skills they ask for.' : ''}
        </T>
      </View>
      {writer.on && (first && !okay
        ? <FirstTime onYes={() => { setOkay(true); fit(); }}><Button quiet onPress={() => setFirst(false)}>Not now</Button></FirstTime>
        : <View style={styles.set}>
          <Row><Flexa still={!mine.busy} mood={mine.busy ? 'talk' : 'idle'} size={28} /><Button quiet disabled={mine.busy || busy || fitted} onPress={() => { if (okay) fit(); else setFirst(true); }}>{mine.busy ? 'Reading your log.' : fitted ? 'Made for you' : 'Fit it to me'}</Button></Row>
          <T size="xs" tone="soft">{mine.busy ? 'This takes up to twenty seconds.' : fitted ? 'Reasons and extra steps now come from your own entries. Check them before you start.' : `Adds reasons from your log and a few steps this list misses. Uses up to ${writer.costs.roadmap ?? 17} credits.`}</T>
          {fitted && mine.out && <Spent used={mine.out.credits} />}
          {mine.problem && <><Warn>{mine.problem}</Warn><SeePro when={mine.problem} /></>}
        </View>)}
      {draft.phases.map((name, phase) => (
        <View key={name} style={styles.phase}>
          <T bold>{phase + 1}. {name}</T>
          {draft.steps.map((s, i) => s.phase !== phase ? null : (
            <Tick key={i} on={!off.includes(i)} onChange={(on) => setOff(on ? off.filter((x) => x !== i) : [...off, i])} label={s.text}>
              <View style={styles.flex}><T size="sm" tone={off.includes(i) ? 'soft' : 'text'}>{s.text}</T><T size="xs" tone="soft">by {dateLabel(s.due)}{s.note ? `. ${s.note}` : ''}</T></View>
            </Tick>
          ))}
        </View>
      ))}
      <FormBar onSave={save} onCancel={onCancel} saving={busy} problem={problem} saveLabel="Start this plan" />
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0, gap: 1 },
  set: { gap: Spacing.two },
  basis: { flexDirection: 'row', gap: Spacing.two, borderRadius: 12, padding: Spacing.two + 4 },
  phase: { gap: Spacing.two, paddingTop: Spacing.two },
});
