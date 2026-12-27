// "Suggest cards": the way to a goal the person names, as cards they add one by one or all at once (writer-tasks.mjs, `cards`).
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SeePro } from '@/components/billing/see-pro';
import { Sheet } from '@/components/popover';
import { Button, Field, Notice, Row, T, Warn } from '@/components/ui';
import { FirstTime, Spent, enough, useWriting } from '@/components/writer/improve';
import { Radius, Spacing } from '@/constants/theme';
import type { TaskDraft } from '@/data/project-plan';
import { saidYes, useWriter, type Given } from '@/data/writer';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';

type Card = Given<'cards'>['cards'][number];
type Props = { projectId: string; titles: string[]; onAdd: (card: Omit<TaskDraft, 'projectId'>) => Promise<string | null> };
const SIZE = { small: 'An hour or two', medium: 'A day or two', large: 'More than two days', '': '' } as const;

function Window({ projectId, titles, onAdd, onClose }: Props & { onClose: () => void }) {
  const theme = useTheme(), { costs } = useWriter(), { out, busy, problem, run } = useWriting('cards');
  const [goal, setGoal] = useState(''), [first, setFirst] = useState(false), [adding, setAdding] = useState(false), [failed, setFailed] = useState<string | null>(null);
  const ask = () => { run({ id: projectId, goal: goal.trim(), cards: titles.slice(0, 30) }); };
  const left = (out?.cards ?? []).filter((c) => !titles.includes(c.title));
  const add = async (cards: Card[]) => {
    setAdding(true); setFailed(null);
    // one after the other, so they keep their order on the board
    for (const c of cards) { const said = await onAdd({ title: c.title, problem: c.why, note: c.done ? `Done when: ${c.done}` : '', size: c.size, column: 'planned' }); if (said) { setFailed(said); break; } track('writing_taken', { task: 'cards' }); }
    setAdding(false);
  };
  return (
    <Sheet open onClose={onClose} title="Suggest cards" icon="feather" width={600} foot={first ? undefined : (
      <View style={styles.stack}>
        <Row>
          {out && !busy ? left.length > 0 && <Button icon="plus" disabled={adding} onPress={() => add(left)}>{adding ? 'Adding.' : left.length === 1 ? 'Add it to Planned' : `Add all ${left.length} to Planned`}</Button>
            : <Button icon="feather" disabled={busy || !enough(goal)} onPress={() => (saidYes() ? ask() : setFirst(true))}>{busy ? 'One moment' : 'Suggest cards'}</Button>}
          {out && !busy && <Button quiet icon="refresh-cw" disabled={adding || !enough(goal)} onPress={ask}>Ask again</Button>}
          <Button quiet onPress={onClose}>{out ? 'Done' : 'Cancel'}</Button>
        </Row>
        {out && !busy ? <Spent used={out.credits} /> : <T size="xs" tone="soft">Uses up to {costs.cards ?? 10} credits.</T>}
      </View>
    )}>
      {first ? <View style={styles.pad}><FirstTime onYes={() => { setFirst(false); ask(); }}><Button quiet onPress={() => setFirst(false)}>Not now</Button></FirstTime></View> : (
        <View style={[styles.stack, styles.pad]} accessibilityLiveRegion="polite">
          <Field label="What should be true when this project has worked?" tall value={goal} onChangeText={setGoal} maxLength={300} autoFocus placeholder="Like: A shop owner can close the month without asking us for help" hint="One sentence. The cards lead from here to that." />
          {busy && <Notice loading shape="rows">Planning the way there.</Notice>}
          {(problem || failed) && <Warn>{problem ?? failed}</Warn>}
          <SeePro when={problem} />
          {out && !busy && out.cards.map((c) => (
            <View key={c.title} style={[styles.card, { borderColor: theme.line, backgroundColor: theme.raised }]}>
              <View style={styles.flex}>
                <T bold>{c.title}</T>
                {c.why !== '' && <T size="sm">{c.why}</T>}
                {c.done !== '' && <T size="sm" tone="soft">Done when: {c.done}</T>}
                {c.size !== '' && <T size="xs" tone="soft">{SIZE[c.size]}</T>}
              </View>
              {titles.includes(c.title) ? <T size="sm" tone="soft">Added</T> : <Button quiet icon="plus" disabled={adding} label={`Add: ${c.title}`} onPress={() => add([c])}>Add</Button>}
            </View>
          ))}
        </View>
      )}
    </Sheet>
  );
}

export function SuggestCards(props: Props) {
  const { on } = useWriter(), [open, setOpen] = useState(false);
  if (!on) return null;
  return <><Button quiet icon="feather" onPress={() => setOpen(true)}>Suggest cards</Button>{open && <Window {...props} onClose={() => setOpen(false)} />}</>;
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0, gap: 3 },
  pad: { padding: Spacing.three + 4 },
  stack: { gap: Spacing.three },
  card: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.three, borderWidth: 1, borderRadius: Radius.control, padding: Spacing.three },
});
