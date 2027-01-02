import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';

import type { IconName } from '@/components/icon';
import { OneEntry } from '@/components/ask/one-entry';
import { Composer, EntryCard, EntryRow, Heat } from '@/components/log';
import { LogHelpers } from '@/components/log/helpers';
import { FromResume } from '@/components/log-resume';
import { Calendar, Timeline } from '@/components/log-views';
import { Spot } from '@/components/tour';
import { Button, Card, Label, Notice, Pill, Row, Screen, Segmented, Split, T } from '@/components/ui';
import { SumUp } from '@/components/writer/long';
import { Spacing } from '@/constants/theme';
import { KIND, WORK, dayLabel, shortDay, type Kind } from '@/data/sample';
import { dated } from '@/data/span';
import { useStore } from '@/data/store';
import { track } from '@/lib/analytics';
import { useLive } from '@/lib/session';

// "By company" is drawn from the sample companies: a person's own log has the other two views.
const ALL_VIEWS = ['List', 'Timeline', 'Calendar', 'Cards', 'By company'] as const;
const LIVE_VIEWS = ['List', 'Timeline', 'Calendar', 'Cards'] as const;
type ViewName = (typeof ALL_VIEWS)[number];
const VIEW_ICON: Record<ViewName, IconName> = { List: 'list', Timeline: 'git-commit', Calendar: 'calendar', Cards: 'grid', 'By company': 'briefcase' };
const VIEW_KEY = 'fmw-log-view';
const slugOf = (v: ViewName) => v.toLowerCase().replace(' ', '-') as 'list' | 'timeline' | 'calendar' | 'cards' | 'by-company';

export default function Log() {
  const live = useLive();
  const VIEWS: readonly (typeof ALL_VIEWS)[number][] = live ? LIVE_VIEWS : ALL_VIEWS;
  const { entries, compose, loading, more, loadMore, failed, error, reload } = useStore();
  const narrow = useWindowDimensions().width < 720;
  const write = useLocalSearchParams<{ write?: string }>().write ? 1 : 0;   // "Write an entry" from the home screen of a phone
  const [view, setShown] = useState<ViewName>('List');
  // The view last used is remembered on this device. Read after the first paint.
  useEffect(() => {
    try {
      const kept = localStorage.getItem(VIEW_KEY) as ViewName | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved choice is only known in the browser
      if (kept && (VIEWS as readonly string[]).includes(kept)) setShown(kept);
    } catch { /* starts on the list */ }
  }, [VIEWS]);
  const setView = (v: ViewName) => { setShown(v); track('log_view_changed', { view: slugOf(v) }); try { localStorage.setItem(VIEW_KEY, v); } catch { /* not remembered */ } };
  const [kind, setKind] = useState<Kind | null>(null);
  const [tag, setTag] = useState<string | null>(null);
  const shown = entries.filter((e) => (!kind || e.kind === kind) && (!tag || e.tags.includes(tag)));
  const onDays = dated(shown);   // the rest came from a resume and has no day
  const days = [...new Set(onDays.map((e) => e.daysAgo))].sort((a, b) => a - b);
  const counts = new Map<string, number>();
  entries.forEach((e) => e.tags.forEach((t) => counts.set(t, (counts.get(t) ?? 0) + 1)));
  const tags = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 10);
  return (
    <Screen title="Work log" lede="What you really did, a minute a day. Everything else is built from this." action={<Segmented options={VIEWS} value={view} onChange={setView} icons={VIEW_ICON} compact={narrow} />}>
      <Split
        side={<>
          <Card><Label>Last 12 weeks</Label><Heat /></Card>
          <SumUp />
          <Card>
            <Label>Tags</Label>
            {tags.length === 0 && <T size="sm" tone="soft">Add #tags when you write and they gather here.</T>}
            <Row>{tags.map(([t, n]) => <Pill key={t} icon="hash" selected={tag === t} onPress={() => setTag(tag === t ? null : t)}>{t} {n}</Pill>)}</Row>
          </Card>
          <Card>
            <Label>{live ? 'By kind' : 'This month'}</Label>
            {(Object.keys(KIND) as Kind[]).map((k) => (
              <Row key={k} style={styles.between}><Row><View style={[styles.dot, { backgroundColor: KIND[k].color }]} /><T size="sm">{KIND[k].label}</T></Row><T size="sm" bold>{entries.filter((e) => e.kind === k).length}</T></Row>
            ))}
          </Card>
        </>}>
        <OneEntry />
        {view !== 'Calendar' && <><Spot name="compose"><Composer focusOn={compose + write} /></Spot><LogHelpers /></>}
        <Row>
          <Pill selected={!kind} onPress={() => setKind(null)}>Everything</Pill>
          {(Object.keys(KIND) as Kind[]).map((k) => <Pill key={k} dot={KIND[k].color} selected={kind === k} onPress={() => setKind(kind === k ? null : k)}>{KIND[k].label}</Pill>)}
          <T size="xs" tone="soft" style={styles.count}>{shown.length} {shown.length === 1 ? 'entry' : 'entries'}{tag ? ` tagged #${tag}` : ''}</T>
        </Row>
        {shown.length === 0 && !(view === 'Calendar' && !loading && !failed) && (loading ? <Notice loading>Loading your log.</Notice>
          : failed ? <Notice error={error} onRetry={reload} />
          : entries.length === 0 ? <Notice icon="edit-3" flexa="happy" title="A blank page. My favourite.">{live ? 'Write the first entry above: one or two lines on what you did today. It is saved to your account.' : 'Write the first entry above.'}</Notice>
          : <Notice icon="filter" title="Nothing matches that." action={<Button quiet onPress={() => { setKind(null); setTag(null); }}>Show everything</Button>}>No entry has that kind and tag together.</Notice>)}
        {view === 'List' && days.map((d) => (
          <Card key={d} style={styles.group}>
            <T bold>{dayLabel(d)}</T>
            <View>{onDays.filter((e) => e.daysAgo === d).map((e, i, all) => <EntryRow key={e.id} entry={e} last={i === all.length - 1} />)}</View>
          </Card>
        ))}
        {view === 'Timeline' && onDays.length > 0 && <Timeline entries={onDays} />}
        {(view === 'List' || view === 'Timeline') && <FromResume entries={shown} />}
        {view === 'Calendar' && !(loading && entries.length === 0) && !failed && <Calendar entries={onDays} undated={shown.length - onDays.length} more={more} onMore={loadMore} />}
        {view === 'By company' && WORK.filter((w) => shown.some((e) => w.projects.includes(e.project ?? ''))).map((w) => (
          <Card key={w.name} style={styles.group}>
            <Row style={styles.between}>
              <View><T size="lg" bold>{w.name}</T><T size="xs" tone="soft">{[w.role, w.years].filter(Boolean).join(' · ') || 'Not a job'}</T></View>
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
        {more && view !== 'Calendar' && <Row><Button quiet icon="chevrons-down" onPress={loadMore}>Show older entries</Button></Row>}
      </Split>
    </Screen>
  );
}

const styles = StyleSheet.create({
  between: { justifyContent: 'space-between' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  count: { marginLeft: 'auto' },
  group: { gap: Spacing.three },
  project: { gap: Spacing.two, borderTopWidth: 1, borderTopColor: 'rgba(128,128,128,0.25)', paddingTop: Spacing.two },
  cards: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
});
