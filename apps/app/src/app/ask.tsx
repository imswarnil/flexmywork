// Ask your log: a chat whose answers come only from the person's entries. Chats are saved, but only
// the newest five; starting a sixth deletes the oldest.
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Button, Card, Label, Pill, Progress, Row, Screen, Segmented, Split, T, useView , soonInLive } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { ASK, CHATS, CHATS_KEPT, shortDay, type Chat } from '@/data/sample';
import { useStore } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';

const VIEWS = ['Chat', 'History'] as const;

function Ask() {
  const theme = useTheme();
  const { entries } = useStore();
  const [view, setView] = useView(VIEWS);
  const [chats, setChats] = useState<Chat[]>(CHATS);
  const [open, setOpen] = useState(CHATS[0].id);
  const [asked, setAsked] = useState<string[]>([]);
  const [text, setText] = useState('');
  const day = (id: string) => { const e = entries.find((x) => x.id === id); return e ? shortDay(e.daysAgo) : ''; };
  const chat = chats.find((c) => c.id === open) ?? chats[0];
  const first = chat?.id === 'c5';
  const startNew = () => {
    const id = `n${Date.now()}`;
    setChats((all) => [{ id, title: 'New chat', daysAgo: 0, turns: 0 }, ...all].slice(0, CHATS_KEPT)); // the oldest falls off
    setOpen(id); setAsked([]); setView('Chat');
  };
  const send = () => { const q = text.trim(); if (!q) return; setAsked([...asked, q]); setText(''); };
  const kept = <T size="xs" tone="soft">Your newest {CHATS_KEPT} chats are kept. Starting a new one deletes the oldest. Anything worth keeping can be saved to your log.</T>;

  return (
    <Screen title="Ask your log" lede="Answers come only from what you wrote. Every line shows the entry it came from." action={<Row><Segmented options={VIEWS} value={view} onChange={setView} /><Button onPress={startNew}>New chat</Button></Row>}>
      {view === 'History' ? (
        <>
          <Card><Row style={styles.between}><Label>Saved chats</Label><T size="sm" bold>{chats.length} of {CHATS_KEPT}</T></Row><Progress value={chats.length / CHATS_KEPT} color={Brand.orange} />{kept}</Card>
          {chats.map((c, i) => (
            <Card key={c.id}>
              <Row style={styles.between}>
                <View style={styles.flex}><T bold>{c.title}</T><T size="xs" tone="soft">{c.daysAgo === 0 ? 'today' : shortDay(c.daysAgo)} · {c.turns} messages{i === chats.length - 1 && chats.length === CHATS_KEPT ? '  ·  next to be deleted' : ''}</T></View>
                <Row><Button quiet onPress={() => { setOpen(c.id); setAsked([]); setView('Chat'); }}>Open</Button><Button quiet>Save to my log</Button><Button quiet onPress={() => setChats(chats.filter((x) => x.id !== c.id))}>Delete</Button></Row>
              </Row>
            </Card>
          ))}
        </>
      ) : (
        <Split sideWidth={310}
          side={<>
            <Card>
              <Row style={styles.between}><Label>History</Label><T size="xs" tone="soft">{chats.length} of {CHATS_KEPT}</T></Row>
              <View>
                {chats.map((c) => (
                  <Pressable key={c.id} onPress={() => { setOpen(c.id); setAsked([]); }} accessibilityRole="button" style={[styles.chat, c.id === chat?.id && { backgroundColor: theme.backgroundSelected }]}>
                    <T size="sm" bold={c.id === chat?.id} numberOfLines={1}>{c.title}</T>
                    <T size="xs" tone="soft">{c.daysAgo === 0 ? 'today' : shortDay(c.daysAgo)}</T>
                  </Pressable>
                ))}
              </View>
              {kept}
            </Card>
            <Card><Label>Try asking</Label>{ASK.ideas.map((q) => <Pill key={q} onPress={() => setText(q)}>{q}</Pill>)}</Card>
            <Card><Label>What it will not use</Label><T size="sm" tone="soft">Entries you marked private, and the names of companies you marked confidential.</T></Card>
          </>}>
          {first && <>
            <View style={[styles.question, { backgroundColor: theme.text }]}><T style={{ color: theme.background }}>{ASK.question}</T></View>
            <Card>
              <Row><View style={styles.spark}><Icon name="message-circle" size={11} color="#fff" /></View><Label>From your log</Label></Row>
              <T>{ASK.answer}</T>
              {ASK.points.map((p, i) => (
                <Row key={p.from} style={styles.point} gap={Spacing.two + 2}>
                  <T bold tone="soft">{i + 1}</T>
                  <View style={styles.grow}><T>{p.text}</T><Row><Pill dot={Brand.orange}>entry of {day(p.from)}</Pill></Row></View>
                </Row>
              ))}
              <View style={[styles.none, { borderColor: theme.line }]}><T size="sm" tone="soft">{ASK.none}</T></View>
              <Row><Button quiet>Copy</Button><Button quiet>Use in a resume</Button><Button quiet>Save to my log</Button></Row>
            </Card>
          </>}
          {!first && asked.length === 0 && <Card><T bold>{chat?.title}</T><T size="sm" tone="soft">{chat && chat.turns > 0 ? 'A saved chat. Its messages load here once the server is connected.' : 'Ask anything about your work. For example: what did I ship last month?'}</T></Card>}
          {asked.map((q, i) => (
            <View key={i} style={styles.turn}>
              <View style={[styles.question, { backgroundColor: theme.text }]}><T style={{ color: theme.background }}>{q}</T></View>
              <Card><Row><View style={styles.spark}><Icon name="message-circle" size={11} color="#fff" /></View><Label>Sample</Label></Row><T tone="soft">This is where the answer will be, written from your entries with the source under each line. Answers are not switched on yet.</T></Card>
            </View>
          ))}
          <Card style={styles.ask}>
            <TextInput value={text} onChangeText={setText} onSubmitEditing={send} placeholder="Ask about your work…" placeholderTextColor={theme.textSecondary} accessibilityLabel="Ask your log" style={[styles.input, { color: theme.text }]} />
            <Button onPress={send}>Ask</Button>
          </Card>
        </Split>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  between: { justifyContent: 'space-between', gap: Spacing.three },
  flex: { flex: 1, gap: 2 },
  grow: { flex: 1, gap: 6 },
  white: { color: '#fff' },
  chat: { paddingVertical: 7, paddingHorizontal: Spacing.two, borderRadius: 10, gap: 1 },
  turn: { gap: Spacing.three },
  question: { alignSelf: 'flex-end', maxWidth: 520, borderRadius: 18, borderBottomRightRadius: 6, paddingVertical: Spacing.two + 2, paddingHorizontal: Spacing.three },
  spark: { width: 22, height: 22, borderRadius: 11, backgroundColor: Brand.orange, alignItems: 'center', justifyContent: 'center' },
  point: { alignItems: 'flex-start', flexWrap: 'nowrap' },
  none: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 12, padding: Spacing.two + 2 },
  ask: { flexDirection: 'row', alignItems: 'center' },
  input: { flex: 1, fontSize: 15, paddingVertical: Spacing.one, ...({ outlineStyle: 'none' } as object) },
});

// No backend for this page yet: a signed-in person sees "Coming soon", never the sample person.
export default soonInLive(Ask, 'Ask your log');
