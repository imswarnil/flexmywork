// "Make it a plan": a question of a chat turned into a goal with its steps (writer-tasks.mjs, `goal`). The person sees it first, takes
// out what does not fit, and saves it: then it is a goal like every other.
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SeePro } from '@/components/billing/see-pro';
import { IconButton, Sheet } from '@/components/popover';
import { Button, Done, Field, Notice, Pill, Row, T, Warn } from '@/components/ui';
import { FirstTime, Spent, useWriting } from '@/components/writer/improve';
import { Spacing } from '@/constants/theme';
import { useNext } from '@/data/next';
import { lineOf } from '@/data/use-load';
import { saidYes, useWriter } from '@/data/writer';
import { track } from '@/lib/analytics';

type Props = { q: string; said: string; entries: string[] };
function Window({ q, said, entries, onClose }: Props & { onClose: () => void }) {
  const next = useNext(), router = useRouter(), { out, busy, problem, run } = useWriting('goal');
  const [ok, setOk] = useState(saidYes), [plan, setPlan] = useState<{ title: string; why: string; steps: string[] } | null>(null);
  const [saving, setSaving] = useState(false), [failed, setFailed] = useState<string | null>(null), [saved, setSaved] = useState(false);
  const ask = async () => { const got = await run({ q, said, entries }); if (got) setPlan({ title: got.title, why: got.why, steps: got.steps }); };
  const save = async () => {
    if (!plan || saving) return;
    setSaving(true); setFailed(null);
    try { await next.saveGoal({ title: plan.title.trim(), why: plan.why, steps: plan.steps.map((s) => s.trim()).filter(Boolean).map((text) => ({ text })) }); track('writing_taken', { task: 'goal' }); setSaved(true); }
    catch (e) { setFailed(lineOf(e)); }
    setSaving(false);
  };
  return (
    <Sheet open onClose={onClose} title="Make it a plan" icon="map" width={600} foot={!ok ? undefined : saved ? <Row><Button iconAfter="arrow-right" onPress={() => { onClose(); router.navigate('/goals' as Href); }}>Open your goals</Button><Button quiet onPress={onClose}>Close</Button></Row> : (
      <View style={styles.stack}>
        <Row>{plan ? <Button icon="check" disabled={saving || !plan.title.trim()} onPress={save}>{saving ? 'Saving.' : 'Save as a goal'}</Button> : <Button icon="feather" disabled={busy} onPress={ask}>{busy ? 'One moment' : 'Write the plan'}</Button>}<Button quiet onPress={onClose}>Cancel</Button></Row>
        {out && <Spent used={out.credits} />}
      </View>
    )}>
      <View style={styles.pad} accessibilityLiveRegion="polite">
        {!ok ? <FirstTime onYes={() => { setOk(true); ask(); }}><Button quiet onPress={onClose}>Not now</Button></FirstTime>
          : saved ? <Done>It is in your goals, with {plan?.steps.length === 1 ? 'one step' : `${plan?.steps.length} steps`} to tick off.</Done>
            : busy ? <Notice loading shape="rows">Working out the steps.</Notice>
              : !plan ? <T>We turn this question into a goal with a few steps, from what your entries show. You can change it before it is saved.</T>
                : <>
                  <Field label="The goal" value={plan.title} onChangeText={(title) => setPlan({ ...plan, title })} maxLength={120} />
                  {plan.why !== '' && <T size="sm" tone="soft">{plan.why}</T>}
                  {plan.steps.map((s, i) => (
                    <View key={i} style={styles.step}><T tone="soft" mono>{i + 1}</T><Field accessibilityLabel={`Step ${i + 1}`} value={s} onChangeText={(text) => setPlan({ ...plan, steps: plan.steps.map((x, k) => (k === i ? text : x)) })} maxLength={200} box={styles.flex} />
                      <IconButton icon="x" size={32} tone="soft" label={`Take out step ${i + 1}`} onPress={() => setPlan({ ...plan, steps: plan.steps.filter((_, k) => k !== i) })} /></View>
                  ))}
                </>}
        {(problem || failed) && <Warn>{problem ?? failed}</Warn>}
        <SeePro when={problem} />
      </View>
    </Sheet>
  );
}

export function AsPlan(props: Props) {
  const { on } = useWriter(), [open, setOpen] = useState(false);
  if (!on || !props.entries.length || props.q.trim().split(/\s+/).length < 3) return null;
  return <><Pill icon="map" onPress={() => setOpen(true)}>Make it a plan</Pill>{open && <Window {...props} onClose={() => setOpen(false)} />}</>;
}

const styles = StyleSheet.create({
  pad: { gap: Spacing.three, padding: Spacing.three + 4 },
  stack: { gap: Spacing.two },
  step: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1, minWidth: 0 },
});
