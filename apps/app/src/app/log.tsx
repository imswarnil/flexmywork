import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Composer, EntryCard, EntryRow, Heat } from '@/components/log';
import { Button, Card, Label, Pill, Row, Screen, Segmented, Split, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { KIND, WORK, dayLabel, shortDay, type Kind } from '@/data/sample';
import { useStore } from '@/data/store';
import { config } from '@/lib/config';

const live = config.mode === 'live';
// "By company" needs companies, which are not saved yet: a person's own log has the other two views.
const VIEWS = live ? (['List', 'Cards'] as const) : (['List', 'By company', 'Cards'] as const);

export default function Log() {
  const { entries, query, compose, loading, more, loadMore } = useStore();
  const [view, setView] = useState<(typeof VIEWS)[number]>('List');
  const [kind, setKind] = useState<Kind | null>(null);
  const [tag, setTag] = useState<string | null>(null);
  const q = query.trim().toLowerCase();
  const shown = entries.filter((e) => (!kind || e.kind === kind) && (!tag || e.tags.includes(tag)) && (!q || `${e.text} ${e.tags.join(' ')} ${e.project ?? ''}`.toLowerCase().includes(q)));
  const days = [...new Set(shown.map((e) => e.daysAgo))].sort((a, b) => a - b);
  const counts = new Map<string, number>();
  entries.forEach((e) => e.tags.forEach((t) => counts.set(t, (counts.get(t) ?? 0) + 1)));
  const tags = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 10);
  return (
    <Screen title="Work log" lede="What you really did, a minute a day. Everything else is built from this." action={<Segmented options={VIEWS} value={view} onChange={setView} />}>
      <Split
        side={<>
          <Card><Label>Last 12 weeks</Label><Heat /></Card>
          <Card>
            <Label>Tags</Label>
            <Row>{tags.map(([t, n]) => <Pill key={t} selected={tag === t} onPress={() => setTag(tag === t ? null : t)}>#{t} {n}</Pill>)}</Row>
          </Card>
          <Card>
            <Label>{live ? 'By kind' : 'This month'}</Label>
            {(Object.keys(KIND) as Kind[]).map((k) => (
              <Row key={k} style={styles.between}><Row><View style={[styles.dot, { backgroundColor: KIND[k].color }]} /><T size="sm">{KIND[k].label}</T></Row><T size="sm" bold>{entries.filter((e) => e.kind === k).length}</T></Row>
            ))}
          </Card>
        </>}>
        <Composer focusOn={compose} />
        <Row>
          <Pill selected={!kind} onPress={() => setKind(null)}>Everything</Pill>
          {(Object.keys(KIND) as Kind[]).map((k) => <Pill key={k} dot={KIND[k].color} selected={kind === k} onPress={() => setKind(kind === k ? null : k)}>{KIND[k].label}</Pill>)}
          <T size="xs" tone="soft" style={styles.count}>{shown.length} {shown.length === 1 ? 'entry' : 'entries'}{q ? ` for "${query.trim()}"` : ''}</T>
        </Row>
        {shown.length === 0 && <Card><T tone="soft">{loading ? 'Loading your log.' : live && entries.length === 0 ? 'Your log is empty. Write the first entry above: it is saved to your account.' : 'Nothing in your log matches that.'}</T></Card>}
        {view === 'List' && days.map((d) => (
          <Card key={d} style={styles.group}>
            <T bold>{dayLabel(d)}</T>
            <View>{shown.filter((e) => e.daysAgo === d).map((e) => <EntryRow key={e.id} entry={e} />)}</View>
          </Card>
        ))}
        {view === 'By company' && WORK.filter((w) => shown.some((e) => w.projects.includes(e.project ?? ''))).map((w) => (
          <Card key={w.name} style={styles.group}>
            <Row style={styles.between}>
              <View><T size="lg" bold>{w.name}{w.confidential ? '  🔒' : ''}</T><T size="xs" tone="soft">{[w.role, w.years].filter(Boolean).join(' · ') || 'Not a job'}</T></View>
              <Pill>{w.industry}</Pill>
            </Row>
            {w.projects.filter((p) => shown.some((e) => e.project === p)).map((p) => {
              const list = shown.filter((e) => e.project === p);
              return (
                <View key={p} style={styles.project}>
                  <Row style={styles.between}>
                    <T bold>{p}</T>
                    <Row>{(Object.keys(KIND) as Kind[]).filter((k) => list.some((e) => e.kind === k)).map((k) => <Pill key={k} dot={KIND[k].color}>{list.filter((e) => e.kind === k).length} {KIND[k].label.toLowerCase()}</Pill>)}<T size="xs" tone="soft">{shortDay(Math.max(...list.map((e) => e.daysAgo)))} to {shortDay(Math.min(...list.map((e) => e.daysAgo)))}</T></Row>
                  </Row>
                  <View>{list.map((e) => <EntryRow key={e.id} entry={e} />)}</View>
                </View>
              );
            })}
          </Card>
        ))}
        {view === 'Cards' && <View style={styles.cards}>{shown.map((e) => <EntryCard key={e.id} entry={e} />)}</View>}
        {more && <Row><Button quiet onPress={loadMore}>Show older entries</Button></Row>}
      </Split>
    </Screen>
  );
}

const styles = StyleSheet.create({
  between: { justifyContent: 'space-between' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  count: { marginLeft: 'auto' },
  group: { gap: Spacing.three },
  project: { gap: Spacing.two, borderTopWidth: 1, borderTopColor: '#dedad033', paddingTop: Spacing.two },
  cards: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
});
