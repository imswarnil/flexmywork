import { useState } from 'react';
import { View } from 'react-native';

import { Composer, EntryRow, Heat } from '@/components/log';
import { Card, Label, Pill, Row, Screen, Split, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { KIND, dayLabel, type Kind } from '@/data/sample';
import { useStore } from '@/data/store';

export default function Log() {
  const { entries, query, compose } = useStore();
  const [kind, setKind] = useState<Kind | null>(null);
  const [tag, setTag] = useState<string | null>(null);
  const q = query.trim().toLowerCase();
  const shown = entries.filter((e) => (!kind || e.kind === kind) && (!tag || e.tags.includes(tag)) && (!q || `${e.text} ${e.tags.join(' ')}`.toLowerCase().includes(q)));
  const days = [...new Set(shown.map((e) => e.daysAgo))].sort((a, b) => a - b);
  const counts = new Map<string, number>();
  entries.forEach((e) => e.tags.forEach((t) => counts.set(t, (counts.get(t) ?? 0) + 1)));
  const tags = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 10);
  return (
    <Screen title="Work log" lede="What you really did, a minute a day. Everything else is built from this.">
      <Split
        side={<>
          <Card><Label>Last 12 weeks</Label><Heat /></Card>
          <Card>
            <Label>Tags</Label>
            <Row>{tags.map(([t, n]) => <Pill key={t} selected={tag === t} onPress={() => setTag(tag === t ? null : t)}>#{t} {n}</Pill>)}</Row>
          </Card>
          <Card>
            <Label>This month</Label>
            {(Object.keys(KIND) as Kind[]).map((k) => (
              <Row key={k} style={{ justifyContent: 'space-between' }}><Row><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: KIND[k].color }} /><T size="sm">{KIND[k].label}</T></Row><T size="sm" bold>{entries.filter((e) => e.kind === k).length}</T></Row>
            ))}
          </Card>
        </>}>
        <Composer focusOn={compose} />
        <Row>
          <Pill selected={!kind} onPress={() => setKind(null)}>Everything</Pill>
          {(Object.keys(KIND) as Kind[]).map((k) => <Pill key={k} dot={KIND[k].color} selected={kind === k} onPress={() => setKind(kind === k ? null : k)}>{KIND[k].label}</Pill>)}
          <T size="xs" tone="soft" style={{ marginLeft: 'auto' }}>{shown.length} {shown.length === 1 ? 'entry' : 'entries'}{q ? ` for "${query.trim()}"` : ''}</T>
        </Row>
        {days.length === 0 && <Card><T tone="soft">Nothing in your log matches that.</T></Card>}
        {days.map((d) => (
          <Card key={d} style={{ gap: Spacing.three }}>
            <T bold>{dayLabel(d)}</T>
            <View>{shown.filter((e) => e.daysAgo === d).map((e) => <EntryRow key={e.id} entry={e} />)}</View>
          </Card>
        ))}
      </Split>
    </Screen>
  );
}
