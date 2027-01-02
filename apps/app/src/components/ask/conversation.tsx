// A chat as it is read: each question on the right, and under it the counted line and the entries it was found in,
// as small cards that open the entry in the log. An empty chat offers a few questions to start with.
import { useRouter, type Href } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, ScrollView, Share, StyleSheet, View, type NativeScrollEvent, type LayoutChangeEvent, type NativeSyntheticEvent } from 'react-native';

import { dateLabel } from '@/components/date-field';
import { Flexa } from '@/components/flexa';
import { Icon } from '@/components/icon';
import { Button, Notice, Pill, Row, T } from '@/components/ui';
import { ShortAnswer } from '@/components/writer/short-answer';
import { Radius, Spacing } from '@/constants/theme';
import type { Message, Source } from '@/data/ask-chats';
import { useWorkData, type AskFilter } from '@/data/next';
import { KIND } from '@/data/sample';
import { spanLabel } from '@/data/span';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';

import { AsPlan } from './as-plan';
import type { AskPage } from './use-ask';

const whenOf = (s: Source) => (s.dateFrom ? spanLabel({ from: s.dateFrom, to: s.dateTo ?? '' }) : dateLabel(s.date));
const IDEAS = ['What did I ship last week?', 'Where did I help someone?', 'What did I learn this year?', 'What did I do last month?'];

function SourceCard({ source }: { source: Source }) {
  const theme = useTheme(), router = useRouter(), kind = KIND[source.kind];
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`${whenOf(source)}. ${source.text} Open it in the log.`} onPress={() => { track('ask_source_opened'); router.navigate(`/log?entry=${encodeURIComponent(source.id)}` as Href); }}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.source, { backgroundColor: theme.backgroundElement, borderColor: hovered || pressed ? theme.edge : theme.line, boxShadow: theme.lift }]}>
      <T size="sm">{source.text}</T>
      <Row gap={6} style={styles.about}>
        <View style={[styles.dot, { backgroundColor: kind?.color ?? theme.faint }]} />
        <T size="xs" tone="soft">{[kind?.label, whenOf(source), source.project || source.company].filter(Boolean).join(' · ')}</T>
        {source.private && <Pill icon="lock">Personal</Pill>}
      </Row>
    </Pressable>
  );
}

function Question({ q, filter }: { q: string; filter: AskFilter }) {
  const theme = useTheme(), { projects } = useWorkData();
  const only = [filter.kind && KIND[filter.kind]?.label, filter.projectId && projects.find((p) => p.id === filter.projectId)?.name, filter.includePrivate && 'Personal entries included'].filter(Boolean).join(' · ');
  return (
    <View style={styles.mine}>
      <View style={[styles.bubble, { backgroundColor: theme.backgroundSelected }]}><T selectable>{q}</T></View>
      {only !== '' && <T size="xs" tone="soft">{only}</T>}
    </View>
  );
}

function Turn({ message: m, entries }: { message: Message; entries: Map<string, Source> }) {
  const theme = useTheme();
  const [copied, setCopied] = useState<'' | 'Copied' | 'Could not copy'>('');
  const found = m.sources.map((id) => entries.get(id)).filter((x): x is Source => !!x), missing = m.sources.length - found.length;
  const words = m.lines ?? [], [shown, setShown] = useState(!words.length);
  const days = (ids: string[]) => ids.map((one) => entries.get(one)).filter((x): x is Source => !!x).map(whenOf).join(', ');
  const copy = async () => {
    const text = [...words.map((l) => l.text), m.text, ...found.map((s) => `${whenOf(s)}: ${s.text}`)].join('\n\n');
    try { if (Platform.OS === 'web') await navigator.clipboard.writeText(text); else await Share.share({ message: text }); track('ask_copied'); setCopied('Copied'); } catch { setCopied('Could not copy'); }
    setTimeout(() => setCopied(''), 2000);
  };
  return (
    <View style={styles.turn}>
      <Question q={m.q} filter={m.filter} />
      <View style={styles.answer}>
        {words.length > 0 && <View style={styles.words}>{words.map((l, i) => <View key={i}><T selectable>{l.text}</T><T size="xs" tone="soft">{days(l.from)}</T></View>)}</View>}
        {words.length > 0
          ? <Pressable onPress={() => setShown(!shown)} accessibilityRole="button" accessibilityState={{ expanded: shown }} style={styles.copy}><Icon name={shown ? 'chevron-up' : 'chevron-down'} size={14} tone="soft" /><T size="sm" tone="soft">{shown ? 'Hide the entries' : `Show the ${found.length === 1 ? 'entry' : `${found.length} entries`} behind it`}</T></Pressable>
          : <T selectable>{m.text}</T>}
        {shown && found.map((s) => <SourceCard key={s.id} source={s} />)}
        {missing > 0 && <T size="sm" tone="soft">{missing === 1 ? 'One entry it showed is' : `${missing} entries it showed are`} no longer in your log.</T>}
        {found.length > 0 && <Row>
          <Pressable onPress={copy} accessibilityRole="button" accessibilityLabel="Copy this answer" style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.copy, hovered && { backgroundColor: theme.backgroundSelected }]}>
            <Icon name={copied === 'Copied' ? 'check' : 'copy'} size={14} tone="soft" /><T size="xs" tone="soft" accessibilityLiveRegion="polite">{copied || 'Copy'}</T>
          </Pressable>
          {!words.length && found.some((s) => !s.private) && <ShortAnswer q={m.q} sources={found.filter((s) => !s.private)} whenOf={whenOf} />}
          <AsPlan q={m.q} said={words.map((l) => l.text).join(' ')} entries={found.filter((s) => !s.private).map((s) => s.id)} />
          <T size="xs" tone="soft">{m.mode === 'meaning' ? 'Found by meaning' : 'Found by words'}</T>
        </Row>}
      </View>
    </View>
  );
}

function Start({ page }: { page: AskPage }) {
  const theme = useTheme(), { projects } = useWorkData(), next = page.list?.next;
  const ideas = [...IDEAS.slice(0, projects.length ? 3 : 4), ...projects.slice(0, 1).map((p) => `What did I do on ${p.name}?`)];
  return (
    <View style={styles.start}>
      <Flexa mood="happy" size={72} />
      <T size="xl" bold accessibilityRole="header" style={styles.center}>What do you want to remember?</T>
      <T tone="soft" style={styles.center}>Ask your work log. The answer is what you wrote, with its day.</T>
      <View style={styles.ideas}>
        {ideas.map((q) => (
          <Pressable key={q} onPress={() => { page.ask(q); }} accessibilityRole="button" style={({ hovered, pressed }: { pressed: boolean; hovered?: boolean }) => [styles.idea, { backgroundColor: theme.backgroundElement, borderColor: hovered || pressed ? theme.edge : theme.line }]}>
            <T size="sm" style={styles.flex}>{q}</T><Icon name="arrow-up-right" size={14} color={theme.faint} />
          </Pressable>
        ))}
      </View>
      {next && <T size="sm" tone="soft" style={styles.center}>You have {page.list?.limits.chats} chats, which is all we keep. A new one deletes the oldest: “{next.title}”.</T>}
    </View>
  );
}

export function Conversation({ page }: { page: AskPage }) {
  const theme = useTheme();
  const { open, asking, id } = page;
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  const stick = useRef(true);   // the page follows the newest until the person scrolls up to read
  const last = useRef(0);       // where the newest question starts: it is brought to the top, or as far up as the page goes
  const was = useRef(0);        // how far down the page was a moment ago
  const follow = () => { if (stick.current) list.current?.scrollTo({ y: last.current, animated: false }); };
  const [older, setOlder] = useState(false);
  useEffect(() => { stick.current = true; }, [id, asking]);
  // Only a scroll upwards by the person stops it: a page that grew under them moves nothing up.
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset: { y }, contentSize, layoutMeasurement } = e.nativeEvent, atEnd = contentSize.height - y - layoutMeasurement.height < 80;
    if (atEnd) stick.current = true; else if (y < was.current - 2) stick.current = false;
    was.current = y;
  };
  const newest = { onLayout: (e: LayoutChangeEvent) => { last.current = e.nativeEvent.layout.y; follow(); } };
  const empty = !id && !asking;
  return (
    <ScrollView ref={list} style={styles.flex} contentContainerStyle={[styles.scroll, empty && styles.middle]} onScroll={onScroll} scrollEventThrottle={50} keyboardShouldPersistTaps="handled"
      onContentSizeChange={() => { if (!empty) follow(); }}>
      <View style={styles.column} role="log" aria-label="Conversation" aria-live="polite">
        {empty && <Start page={page} />}
        {id !== '' && !open && !page.failed && <Notice loading shape="chat">Opening the chat.</Notice>}
        {id !== '' && !open && page.failed && <Notice icon="message-circle" title="We could not open this chat." action={<Row><Button quiet icon="refresh-cw" onPress={page.retry}>Try again</Button><Button quiet icon="edit" onPress={() => page.go('')}>New chat</Button></Row>}>{page.failed}</Notice>}
        {open?.next && <Row style={styles.earlier}><Button quiet icon="chevron-up" disabled={older} onPress={async () => { stick.current = false; setOlder(true); await page.earlier(); setOlder(false); }}>{older ? 'Loading.' : 'Earlier questions'}</Button></Row>}
        {open?.messages.map((m, i, all) => <View key={m.id} {...(!asking && i === all.length - 1 ? newest : {})}><Turn message={m} entries={open.entries} /></View>)}
        {asking && <View style={styles.turn} {...newest}><Question q={asking.q} filter={asking.filter} /><Row accessibilityRole="progressbar" accessibilityLabel="Reading your log"><Flexa mood="joy" size={30} /><T size="sm" tone="soft">Reading your log.</T></Row></View>}
        {!asking && page.said !== '' && <T size="sm" tone="soft">{page.said}</T>}
        {!asking && open && open.followUps.length > 0 && <Row gap={6}>{open.followUps.map((f) => {
          const before = open.messages[open.messages.length - 1];
          return <Pressable key={f.label} accessibilityRole="button" onPress={() => { track('ask_follow_up_used'); page.ask(before.q, { ...before.filter, ...f.filter }); }} style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.follow, { borderColor: hovered ? theme.faint : theme.edge }]}><T size="sm">{f.label}</T></Pressable>;
        })}</Row>}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  center: { textAlign: 'center' },
  scroll: { alignItems: 'center', paddingHorizontal: Spacing.three, paddingVertical: Spacing.four },
  middle: { flexGrow: 1, justifyContent: 'center' },
  column: { width: '100%', maxWidth: 760, gap: Spacing.four },
  turn: { gap: Spacing.three },
  mine: { alignSelf: 'flex-end', alignItems: 'flex-end', maxWidth: '86%', gap: 4 },
  bubble: { borderRadius: Radius.window, borderBottomRightRadius: 6, paddingVertical: 9, paddingHorizontal: Spacing.three },
  answer: { gap: Spacing.two + 2 },
  words: { gap: Spacing.two },
  source: { borderWidth: 1, borderRadius: Radius.card, paddingVertical: 11, paddingHorizontal: 14, gap: 6 },
  about: { rowGap: 4 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  copy: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 30, paddingHorizontal: 8, marginLeft: -8, borderRadius: Radius.control },
  start: { alignItems: 'center', gap: Spacing.two + 2 },
  ideas: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, alignSelf: 'stretch', marginTop: Spacing.three },
  idea: { flexGrow: 1, flexBasis: 280, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderWidth: 1, borderRadius: Radius.card, paddingVertical: 10, paddingHorizontal: 14 },
  earlier: { justifyContent: 'center' },
  follow: { minHeight: 34, justifyContent: 'center', borderWidth: 1, borderRadius: 17, paddingHorizontal: 13 },
});
