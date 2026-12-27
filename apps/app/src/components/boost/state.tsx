// Where a listing stands: a small pill, and the card that says it in words.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { day } from '@/components/billing/parts';
import { Icon } from '@/components/icon';
import { Button, Card, Label, Outside, Pill, Row, T, Tile, Warn } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { inCents, markOf, type Listing } from '@/data/boost';
import { host } from '@/data/project';
import { lineOf } from '@/data/use-load';
import { config } from '@/lib/config';

const NAMES = { waiting: ['Waits for us', Brand.sun], live: ['On the board', Brand.teal], refused: ['Not accepted', Brand.orange], hidden: ['Taken down by us', Brand.orange], off: ['Not listed', ''], unsent: ['Not sent in', ''] } as const;
export function StatePill({ listing: l }: { listing: Listing }) {
  const [name, dot] = l.shown && l.state === 'waiting' ? ['On the board, change waits', Brand.sun] : NAMES[l.state];
  return <Pill dot={dot || undefined}>{name}</Pill>;
}
function meaning(l: Listing, paid: number): string {
  switch (l.state) {
    case 'waiting': return l.shown ? 'Your change waits for us. Until we have looked at it, the card from before stays on the board.' : 'We look at every project by hand before it shows. You will see the answer here.';
    case 'live': return l.standing?.place ? `Place ${l.standing.place} of ${l.standing.of} boosted this week, with ${inCents(l.standing.cents)}.` : paid ? `Boosted with ${inCents(paid)} this week. Its place shows here within two minutes.` : 'It stands among the newest. A boost would place it higher for this week.';
    case 'refused': return l.shown ? 'We did not accept your change. The card from before is still on the board. Change it and send it again when you like.' : 'We did not put it on the board. Change it and send it again when you like.';
    case 'hidden': return 'We took it off the board. If you paid for a boost this week, we pay that back. Change the card and send it again, or write to us.';
    case 'off': return 'You took it off the board. Its numbers are kept, and you can send it in again.';
    default: return 'This card has not reached us yet. Send it again.';
  }
}

export function StateCard({ listing: l, paid, live, onEdit, onOff }: { listing: Listing; /** Paid for it this week, in cents. */ paid: number; live: boolean; onEdit: () => void; onOff: () => Promise<void> }) {
  const [asking, setAsking] = useState(false), [busy, setBusy] = useState(false), [problem, setProblem] = useState<string | null>(null);
  const off = async () => { setBusy(true); setProblem(null); try { await onOff(); setAsking(false); } catch (e) { setProblem(lineOf(e)); } setBusy(false); };
  return (
    <Card>
      <Row style={styles.head}><Label>Your card</Label><StatePill listing={l} /></Row>
      <Row gap={Spacing.three} style={styles.card}>
        <Tile icon={markOf(l.icon)} size={46} />
        <View style={styles.words}>
          <T size="lg" bold>{l.name}</T>
          <T tone="soft">{l.line}</T>
          {l.tech.length > 0 && <Row gap={6}>{l.tech.map((t) => <Pill key={t}>{t}</Pill>)}</Row>}
          <Row gap={6}><Icon name="link" size={13} tone="soft" /><T size="sm" tone="soft">{host(l.link)}{l.handle ? `, and your page flexmywork.com/${l.handle}` : ''}</T></Row>
        </View>
      </Row>
      <T size="sm">{meaning(l, paid)}</T>
      {l.reason !== '' && <Warn>We said: {l.reason}</Warn>}
      {l.sentAt !== '' && l.state !== 'off' && <T size="xs" tone="soft">Sent on {day(l.sentAt)}.</T>}
      {problem && <Warn>{problem}</Warn>}
      {asking ? <>
        <T size="sm">Take it off the board now?{paid ? ' Your boost is not paid back, and it counts again if you list the project again this week.' : ''}</T>
        <Row><Button danger disabled={busy} onPress={off}>{busy ? 'Taking it off.' : 'Take it off'}</Button><Button quiet disabled={busy} onPress={() => setAsking(false)}>Keep it</Button></Row>
      </> : (
        <Row>
          <Button quiet icon="edit-2" onPress={onEdit}>{l.state === 'off' ? 'List it again' : 'Change the card'}</Button>
          {l.state !== 'off' && <Button quiet icon="eye-off" onPress={() => setAsking(true)}>Take it off the board</Button>}
          {live && l.shown && <Outside href={`${config.site}/leaderboard`}>Open the leaderboard</Outside>}
        </Row>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { justifyContent: 'space-between', gap: Spacing.three },
  card: { flexWrap: 'nowrap', alignItems: 'flex-start' },
  words: { flex: 1, minWidth: 0, gap: 6 },
});
