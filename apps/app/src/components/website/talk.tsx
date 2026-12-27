// One conversation with somebody who wrote from the person's public page: who they are, what was said,
// an answer, and the ways to end it. Everything a stranger wrote is drawn as text. A link of theirs can
// only be pressed once the person has answered them, and even then it is shown in full first.
import { useRef, useState, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { ago } from '@/components/shell';
import { Button, Card, Done, Field, Label, Outside, Pill, Row, T, Warn } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { lineOf } from '@/data/use-load';
import { useWebsiteChat, WHO_NAME, type Talk, type TalkState } from '@/data/website-chat';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';

const LINK = /https?:\/\/[^\s<>"'`]+/gi;
const linksIn = (text: string) => [...new Set((text.match(LINK) ?? []).map((l) => l.replace(/[).,;:!?]+$/, '')))];
export const STATE_NAME: Record<TalkState, string> = { open: 'Open', closed: 'Closed', blocked: 'Blocked', reported: 'Reported' };
type Sure = 'blocked' | 'reported' | 'remove';
const SURE: Record<Sure, { says: string; yes: string }> = {
  blocked: { says: 'They cannot write to you again, here or in a new talk. They are only told the talk is closed.', yes: 'Block them' },
  reported: { says: 'This blocks them, and sends their name, address and last message to our team.', yes: 'Report and block' },
  remove: { says: 'This removes the talk for both of you. It cannot be undone.', yes: 'Remove the talk' },
};

export function TalkView({ talk, onTalk, onGone, onBack, mail, live }: { talk: Talk; onTalk: (t: Talk) => void; onGone: () => void; onBack?: () => void; mail: boolean; live: boolean }) {
  const theme = useTheme();
  const api = useWebsiteChat();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [sure, setSure] = useState<Sure | null>(null);
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  const stopped = talk.state === 'blocked' || talk.state === 'reported';

  const act = async (run: () => Promise<void>) => { setBusy(true); setProblem(null); setSaid(null); try { await run(); } catch (e) { setProblem(lineOf(e)); } setBusy(false); };
  const reply = () => act(async () => {
    const out = await api.reply(talk.id, text.trim());
    onTalk(out.talk); setText('');
    setSaid(!live ? 'This is made-up data, so nothing was sent.' : out.mailed ? 'Sent. We told them by email that there is an answer.' : 'Sent. They read it with their private link.');
    track('website_talk_answered');
  });
  const move = (state: TalkState) => act(async () => {
    const out = await api.setState(talk.id, state);
    onTalk(out.talk); setSure(null);
    if (state === 'reported') setSaid(!live ? 'This is made-up data, so nothing was reported.' : out.told ? 'Reported. Thank you, our team will look at it.' : 'They are blocked, but the report did not reach us. Please tell us in Help.');
    track('website_talk_state', { state });
  });
  const remove = () => act(async () => { await api.remove(talk.id); track('website_talk_state', { state: 'removed' }); onGone(); });

  return (
    <Card style={styles.card}>
      <Row style={styles.top}>
        {onBack && <Button quiet icon="arrow-left" label="Back to the list" onPress={onBack} />}
        <View style={styles.flex}>
          <T size="lg" bold accessibilityRole="header">{talk.name}</T>
          <T size="sm" tone="soft" selectable>{[talk.company, talk.email].filter(Boolean).join(' · ')}</T>
          {!!talk.as && <T size="sm" tone="soft">Says they are: {WHO_NAME[talk.as].toLowerCase()}</T>}
        </View>
        {talk.state !== 'open' && <Pill>{STATE_NAME[talk.state]}</Pill>}
      </Row>
      {!talk.answered && !stopped && <T size="xs" tone="soft">Anyone can write from your page, and we have not checked who this is.</T>}
      <ScrollView ref={list} style={styles.list} contentContainerStyle={styles.listIn} onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}>
        {talk.messages.map((m) => {
          const mine = m.from === 'person', links = mine ? [] : linksIn(m.text);
          return (
            <View key={m.id} style={[styles.message, mine ? { alignSelf: 'flex-end', backgroundColor: theme.text } : { alignSelf: 'flex-start', backgroundColor: theme.backgroundSelected }]}>
              <T size="sm" selectable style={mine && { color: theme.background }}>{m.text}</T>
              {links.length > 0 && (talk.answered && !stopped
                ? <View style={styles.links}>{links.map((l) => <Outside key={l} href={l}>{l.length > 70 ? `${l.slice(0, 68)}…` : l}</Outside>)}</View>
                : <T size="xs" style={[styles.care, { backgroundColor: theme.warnBg, color: theme.warnText }]}>{stopped ? 'You blocked this sender, so their link stays as text.' : 'This has a link from somebody you have not answered. We leave it as text. Do not sign in or pay on a page you did not expect.'}</T>)}
              <T size="xs" tone="soft" style={mine && { color: theme.background, opacity: 0.7 }}>{mine ? 'You' : talk.name}, {ago(m.at)}</T>
            </View>
          );
        })}
      </ScrollView>
      {problem && <Warn>{problem}</Warn>}
      {said && <Done>{said}</Done>}
      {talk.state === 'open' && (talk.full ? <T size="sm" tone="soft">This talk is full. Share another way to go on, or close it.</T> : (
        <>
          <Field label={`Your answer to ${talk.name}`} tall value={text} maxLength={2000} onChangeText={setText} hint={mail ? 'They get a short email that you answered, without your words or your address.' : 'They read it with the private link they were given.'} />
          <Row><Button icon="send" disabled={busy || !text.trim()} onPress={reply}>{busy ? 'One moment' : 'Send'}</Button></Row>
        </>
      ))}
      {sure ? (
        <View style={[styles.sure, { borderColor: theme.line }]}>
          <T size="sm">{SURE[sure].says}</T>
          <Row><Button danger disabled={busy} onPress={() => { void (sure === 'remove' ? remove() : move(sure)); }}>{SURE[sure].yes}</Button><Button quiet onPress={() => setSure(null)}>Cancel</Button></Row>
        </View>
      ) : (
        <>
          <Label>This talk</Label>
          <Row>
            {talk.state === 'open' && <Button quiet icon="check" disabled={busy} onPress={() => { void move('closed'); }}>Close</Button>}
            {talk.state === 'closed' && <Button quiet icon="rotate-ccw" disabled={busy} onPress={() => { void move('open'); }}>Open again</Button>}
            {stopped && <Button quiet icon="rotate-ccw" disabled={busy} onPress={() => { void move('open'); }}>Unblock</Button>}
            {!stopped && <Button quiet icon="slash" disabled={busy} onPress={() => setSure('blocked')}>Block</Button>}
            {talk.state !== 'reported' && <Button quiet icon="flag" disabled={busy} onPress={() => setSure('reported')}>Report</Button>}
            <Button quiet icon="trash-2" disabled={busy} onPress={() => setSure('remove')}>Remove</Button>
          </Row>
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  card: { gap: Spacing.three },
  top: { flexWrap: 'nowrap', alignItems: 'flex-start' },
  list: { maxHeight: 460 },
  listIn: { gap: Spacing.two + 2 },
  message: { maxWidth: '88%', borderRadius: 16, paddingVertical: Spacing.two + 2, paddingHorizontal: Spacing.three - 2, gap: 5 },
  links: { gap: 2 },
  care: { borderRadius: 8, padding: 8 },
  sure: { borderTopWidth: 1, paddingTop: Spacing.three, gap: Spacing.two },
});
