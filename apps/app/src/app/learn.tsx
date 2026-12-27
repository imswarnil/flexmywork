// Upskill: what you are learning or getting certified in, why, and what we would look at next. Everything
// comes from your own list, saved jobs, dream roles, goals and log (`data/upskill`).
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AddUpskill } from '@/components/upskill/add';
import { UpskillDetail } from '@/components/upskill/detail';
import { ItemCard } from '@/components/upskill/item-card';
import { Overview } from '@/components/upskill/overview';
import { useUpskillList } from '@/components/upskill/use-list';
import { Button, Label, Notice, Screen, Segmented, useView, useWide } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { UpskillItem, UpskillKind } from '@/data/upskill';

const TABS = ['Overview', 'In progress', 'Certificates', 'Done'] as const;

export default function Upskill() {
  const [tab, setTab] = useView(TABS), list = useUpskillList(), wide = useWide(1180), narrow = !useWide(560);
  const [open, setOpen] = useState<string | null>(null), [adding, setAdding] = useState<UpskillKind | null>(null);
  const { items } = list, one = items.find((i) => i.id === open);
  const cards = (some: UpskillItem[]) => <View style={wide ? styles.grid : styles.stack}>{some.map((i) => <View key={i.id} style={wide ? styles.cell : undefined}><ItemCard item={i} list={list} onOpen={() => setOpen(i.id)} /></View>)}</View>;
  const part = (title: string, some: UpskillItem[]) => some.length > 0 && <View style={styles.part}><Label>{title}</Label>{cards(some)}</View>;
  const certs = items.filter((i) => i.kind === 'certificate'), of = (s: UpskillItem['status'], from = items) => from.filter((i) => i.status === s);
  const add = (kind: UpskillKind, text: string) => <Button icon="plus" onPress={() => setAdding(kind)}>{text}</Button>;
  return (
    <Screen title="Upskill" lede="What you are learning, why it matters, and what comes next." action={add(tab === 'Certificates' ? 'certificate' : 'skill', tab === 'Certificates' ? 'Add a certificate' : 'Add')}>
      <Segmented options={TABS} value={tab} onChange={setTab} icons={narrow ? undefined : { Overview: 'home', 'In progress': 'play', Certificates: 'award', Done: 'check-circle' }} />
      {list.loading ? <Notice loading shape="cards">Loading your list.</Notice> : list.failed ? <Notice error={list.failed} onRetry={list.reload} />
        : tab === 'Overview' ? <Overview list={list} onOpen={setOpen} onAdd={() => setAdding('skill')} go={setTab} />
        : tab === 'In progress' ? (of('doing').length + of('planned').length === 0
          ? <Notice flexa="idle" title="Nothing here yet" action={add('skill', 'Add one')}>Add a skill or a certificate, or pick one of the suggestions in Overview.</Notice>
          : <>{part('In progress', of('doing'))}{part('Planned', of('planned'))}</>)
        : tab === 'Certificates' ? (certs.length === 0
          ? <Notice flexa="idle" title="No certificates yet" action={add('certificate', 'Add a certificate')}>Keep the exam date, the topics and your practice in one place. When you pass, it goes to your certificates with one press.</Notice>
          : <>{part('Preparing', of('doing', certs))}{part('Planned', of('planned', certs))}{part('Passed', of('done', certs))}</>)
        : of('done').length === 0 ? <Notice flexa="idle" title="Nothing finished yet">What you finish is kept here, with what it led to.</Notice> : cards(of('done'))}
      {one && <UpskillDetail key={one.id} item={one} list={list} onClose={() => setOpen(null)} />}
      {adding && <AddUpskill list={list} kind={adding} onClose={() => setAdding(null)} onMade={(i) => { setAdding(null); setOpen(i.id); }} />}
    </Screen>
  );
}
const styles = StyleSheet.create({
  stack: { gap: Spacing.three }, part: { gap: Spacing.two + 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three }, cell: { flexGrow: 1, flexBasis: 420, maxWidth: '49.3%' },
});
