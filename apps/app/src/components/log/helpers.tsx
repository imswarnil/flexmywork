// Under the box to write in: the three things that keep a log going. Several days at once, a reminder, and the week as a note.
import { useState } from 'react';
import { Platform, Share, StyleSheet, View } from 'react-native';

import { Sheet } from '@/components/popover';
import { Button, Done, Row, Segmented, T } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useStore } from '@/data/store';
import { weekNote } from '@/data/week-note';
import { useWork } from '@/data/work';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';

import { CatchUp } from './catch-up';
import { RemindForm } from './remind';

const SPANS = ['7 days', '14 days', '30 days'] as const;
function Week() {
  const theme = useTheme(), { entries } = useStore(), { projects } = useWork();
  const [span, setSpan] = useState<(typeof SPANS)[number]>('7 days'), [said, setSaid] = useState('Copy it');
  const { text, count, hidden } = weekNote(entries, Number.parseInt(span, 10), (e) => projects.find((p) => p.id === e.projectId)?.name ?? e.project ?? '');
  const copy = async () => { try { if (Platform.OS === 'web') await navigator.clipboard.writeText(text); else await Share.share({ message: text }); track('week_copied'); setSaid('Copied'); } catch { setSaid('Select it and copy'); } };
  return (
    <View style={styles.panel}>
      <T size="sm" tone="soft">Your own words, for a stand-up, a weekly update or a talk with your manager. Read it before you send it.</T>
      <Segmented options={SPANS} value={span} onChange={(s) => { setSpan(s); setSaid('Copy it'); }} />
      {count ? <View style={[styles.note, { backgroundColor: theme.sunken }]}><T size="sm" selectable>{text}</T></View> : <T>Nothing written in these days yet.</T>}
      {hidden > 0 && <T size="xs" tone="soft">{hidden} personal {hidden === 1 ? 'entry is' : 'entries are'} left out.</T>}
      {count > 0 && <Row><Button icon="copy" onPress={copy}>{said}</Button></Row>}
    </View>
  );
}

type Which = 'catch' | 'remind' | 'week';
const WINDOW = { catch: ['Catch up on several days', 'layers', 680], remind: ['A reminder to write', 'clock', 520], week: ['My week as a note', 'file-text', 600] } as const;
export function LogHelpers() {
  const [open, setOpen] = useState<Which | null>(null), [saved, setSaved] = useState(0);
  const show = (w: Which) => { setSaved(0); setOpen(w); };
  return (
    <>
      <Row gap={Spacing.two}>
        <Button quiet icon="layers" onPress={() => show('catch')}>Catch up</Button>
        <Button quiet icon="file-text" onPress={() => show('week')}>My week</Button>
        <Button quiet icon="clock" onPress={() => show('remind')}>Remind me</Button>
      </Row>
      {saved > 0 && <Done>{saved === 1 ? 'One entry saved.' : `${saved} entries saved, each on its own day.`}</Done>}
      {open && (
        <Sheet open onClose={() => setOpen(null)} title={WINDOW[open][0]} icon={WINDOW[open][1]} width={WINDOW[open][2]}>
          {open === 'catch' ? <CatchUp onClose={() => setOpen(null)} onSaved={(n) => { setOpen(null); setSaved(n); }} /> : open === 'week' ? <Week /> : <View style={styles.panel}><T size="sm" tone="soft">Tie it to something you do anyway, like closing your laptop.</T><RemindForm /></View>}
        </Sheet>
      )}
    </>
  );
}
const styles = StyleSheet.create({ panel: { padding: Spacing.three + 4, gap: Spacing.three }, note: { borderRadius: Radius.card, padding: Spacing.three } });
