// One entry of the log, the same in every view (list, timeline, calendar, cards), and changed where it
// stands: read as words, with its company, project and skills small at the foot. A press anywhere on it opens it: then the words
// can be changed, and everything else stands under them.
import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { data } from '@/components/editable';
import { IconButton } from '@/components/popover';
import { Spot } from '@/components/tour';
import { Button, Card, Meta, Pill, Row, T, Warn } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { KIND, type Entry } from '@/data/sample';
import { whenOf } from '@/data/span';
import { useStore } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';
import { useLive } from '@/lib/session';

import './entry.css';
import { EntryText } from './text';
import { useImprove } from '@/components/writer/improve';
import { Flexa } from '@/components/flexa';
import { Marks, Tools, Values } from './tools';
import { dayOf, useEdit, type Edit } from './use-edit';

/** "Saved", with an undo: quiet, at the end of the first line, where it moves nothing. */
function Said({ edit }: { edit: Edit }) {
  const live = useLive();
  const state = edit.note?.state;
  if (!state || state === 'failed' || (state === 'saving' && !live)) return null;
  return (
    <Row gap={6} style={styles.said} accessibilityLiveRegion="polite">
      <T size="xs" tone="soft">{state === 'saving' ? 'Saving' : state === 'saved' ? 'Saved' : 'Put back'}</T>
      {state === 'saved' && edit.undo && <Pill icon="rotate-ccw" onPress={() => { track('entry_undone'); edit.undo?.(); }}>Undo</Pill>}
    </Row>
  );
}

function EntryBody({ entry, when }: { entry: Entry; /** What stands before its kind: the time, or the day. */ when: string }) {
  const { remove, error } = useStore();
  const edit = useEdit(entry);
  const [writing, setWriting] = useState(false);
  const [open, setOpen] = useState(false);   // being changed: the words, and everything under them
  const [asking, setAsking] = useState<'no' | 'yes' | 'busy' | 'failed'>('no');
  const note = edit.note;
  const better = useImprove({ task: 'entry', text: entry.text, body: { id: entry.id }, off: !!entry.sensitive, onUse: (text) => { edit.save({ text }); }, face: <View style={styles.feather}><Flexa still size={17} />{open && <T size="xs" bold>Improve</T>}</View> });
  const drop = async () => { setAsking('busy'); if (!(await remove(entry.id))) setAsking('failed'); };
  const editing = (on: boolean) => { setOpen(on); setWriting(on); if (!on) setAsking('no'); };
  // The whole entry is the way in. Marked words are being copied, and a menu of it lies over the page, outside its box.
  const press = (e: { currentTarget: Node; target: Node }) => { if (!open && e.currentTarget.contains(e.target) && !window.getSelection()?.toString()) editing(true); };
  return (
    <View {...data({ entry: open ? 'open' : 'shut' })} {...({ onClick: press } as object)} style={styles.body}>
      <View style={styles.head}>
        <Meta>{[when, KIND[entry.kind].label].filter(Boolean).join(' · ')}</Meta>
        {entry.sensitive && <Pill icon="lock">Personal</Pill>}
        <View style={styles.grow} />
        <Said edit={edit} />
        <View {...data({ pencil: '1' })} style={styles.pencil}><IconButton size={32} icon={open ? 'check' : 'edit-2'} label={open ? 'Done with this entry' : 'Change this entry'} onPress={() => editing(!open)} /></View>
        {better.button}
      </View>
      <EntryText entry={entry} edit={edit} open={writing} onOpen={(on) => (on ? editing(true) : setWriting(false))} />
      {better.after}
      {!open && <Marks entry={entry} />}
      {note?.state === 'failed' && (
        <Warn>
          <View style={styles.failed}>
            <T size="sm">{note.why} {note.change.text !== undefined ? 'It is not saved. What you typed is kept here.' : 'That change is not saved.'}</T>
            <Row><Button quiet icon="refresh-cw" onPress={() => edit.save(note.change)}>Try again</Button>{note.change.text !== undefined && <Button quiet icon="edit-2" onPress={() => editing(true)}>Change it</Button>}<Button quiet onPress={edit.forget}>Leave it as it was</Button></Row>
          </View>
        </Warn>
      )}
      {open && <Values entry={entry} edit={edit} />}
      {entry.gif && <Image source={{ uri: entry.gif }} style={styles.gif} contentFit="cover" alt="The GIF on this entry" />}
      {open && (asking === 'no'
        ? <Tools entry={entry} edit={edit} today={dayOf(0)} day={entry.span ? '' : dayOf(entry.daysAgo)} onRemove={() => setAsking('yes')} />
        : <Row><T size="sm">{asking === 'failed' ? error ?? 'We could not remove it.' : 'Remove this entry for good?'}</T><Button danger disabled={asking === 'busy'} onPress={drop}>{asking === 'busy' ? 'One moment' : 'Remove'}</Button><Button quiet onPress={() => setAsking('no')}>Keep</Button></Row>)}
    </View>
  );
}

const timeOf = (e: Entry) => (e.span ? '' : e.time);

/** `dated` shows the day in place of the time, for a list that runs across many days. `compact` is two
 *  lines to read, for a short list on another page: nothing to change there. */
export function EntryRow({ entry, compact, last, dated }: { entry: Entry; compact?: boolean; last?: boolean; dated?: boolean }) {
  const theme = useTheme();
  const when = dated ? whenOf(entry) : timeOf(entry);
  return (
    <Spot name="entry" style={styles.entry}>
      <View style={styles.rail}><View style={[styles.node, { backgroundColor: KIND[entry.kind].color }]} />{!last && <View style={[styles.line, { backgroundColor: theme.line }]} />}</View>
      <View style={[styles.rowBody, last && styles.entryLast]}>
        {compact
          ? <><Row><Meta>{[when, KIND[entry.kind].label].filter(Boolean).join(' · ')}</Meta>{entry.sensitive && <Pill icon="lock">Personal</Pill>}</Row><T numberOfLines={2}>{entry.text}</T></>
          : <EntryBody entry={entry} when={when} />}
      </View>
    </Spot>
  );
}

/** One entry as a card, for the card view. */
export function EntryCard({ entry }: { entry: Entry }) {
  return (
    <Card style={styles.card}>
      <View style={[styles.stripe, { backgroundColor: KIND[entry.kind].color }]} />
      <EntryBody entry={entry} when={whenOf(entry)} />
    </Card>
  );
}

/** One entry on the timeline, which draws its own line beside it. */
export const TimelineEntry = ({ entry }: { entry: Entry }) => <EntryBody entry={entry} when={entry.time} />;

const styles = StyleSheet.create({
  entry: { flexDirection: 'row', gap: Spacing.two + 4 },
  rail: { alignItems: 'center', width: 12, paddingTop: 9 },
  node: { width: 10, height: 10, borderRadius: 5 },
  line: { flex: 1, width: 1, marginTop: 4 },
  rowBody: { flex: 1, minWidth: 0, gap: 5, paddingBottom: Spacing.three },
  entryLast: { paddingBottom: 0 },
  body: { gap: 7, minWidth: 0 },
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 28 },
  grow: { flex: 1 },
  said: { flexWrap: 'nowrap' },
  pencil: { marginVertical: -4 },
  feather: { flexDirection: 'row', alignItems: 'center', gap: 5, minWidth: 28, minHeight: 28, justifyContent: 'center', paddingHorizontal: 5 },
  failed: { gap: Spacing.two },
  gif: { width: 200, maxWidth: '100%', aspectRatio: 4 / 3, borderRadius: 12 },
  card: { flexGrow: 1, flexBasis: 300, maxWidth: 480, overflow: 'hidden', paddingTop: Spacing.three + 6 },
  stripe: { position: 'absolute', top: 0, left: 0, right: 0, height: 5 },
});
