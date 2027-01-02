// The box at the bottom of a chat. It grows with what is written, up to a few lines. Enter sends, Shift and Enter
// makes a new line. When the chat is full it says so and offers a new one.
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { SeePro } from '@/components/billing/see-pro';
import { Icon } from '@/components/icon';
import { Button, Row, T, Warn } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import type { AskFilter } from '@/data/next';
import { useTheme } from '@/hooks/use-theme';

import { FirstTime } from '@/components/writer/improve';
import { Drop } from '@/components/popover';
import { askWords, saidYes, setAskWords, useWriter } from '@/data/writer';

import { countLine } from './model';
import type { AskPage } from './use-ask';

const MOST = 500, TALLEST = 200;

/** Whether the answer is also written in words. The first time it says where the text goes. */
function InWords() {
  const theme = useTheme(), { on, costs } = useWriter(), [, draw] = useState(0);
  if (!on) return null;
  const yes = askWords(), set = (to: boolean) => { setAskWords(to); draw((n) => n + 1); };
  const face = <View style={[styles.private, { backgroundColor: yes ? theme.accentBg : 'transparent' }]}><Icon name="feather" size={14} color={yes ? theme.accentText : theme.textSecondary} /><T size="xs" style={{ color: yes ? theme.accentText : theme.textSecondary }}>{yes ? 'Answers in words' : 'Entries only'}</T></View>;
  if (!saidYes()) return <Drop bare width={400} hint="Answer in words too" label={face} menu={(close) => <View style={styles.first}><FirstTime onYes={() => { close(); set(true); }}><Button quiet onPress={close}>Not now</Button></FirstTime></View>} />;
  return <Pressable onPress={() => set(!yes)} accessibilityRole="switch" accessibilityState={{ checked: yes }} accessibilityLabel="Answer in words too" {...({ title: `An answer in words takes up to ${costs.answer ?? 3} credits` } as object)}>{face}</Pressable>;
}

export function Composer({ page, focus }: { page: AskPage; /** Ready to write as soon as the page opens. */ focus: boolean }) {
  const theme = useTheme();
  const [text, setText] = useState('');
  const [mine, setMine] = useState(false);
  const box = useRef<ComponentRef<typeof TextInput>>(null);
  const { open, limits, asking, problem } = page, chatId = page.id;
  // The browser's box does not grow by itself: it is measured again each time the words change.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = box.current as unknown as HTMLTextAreaElement | null;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, TALLEST)}px`;
  }, [text]);
  useEffect(() => { if (focus) box.current?.focus(); }, [focus, chatId]);

  const send = async () => {
    const q = text.trim();
    if (!q || asking) return;
    const filter: AskFilter = mine ? { includePrivate: true } : {};
    setText('');
    if (!(await page.ask(q, filter))) setText((now) => now || q);   // it did not work: the words come back
  };
  const count = open && limits ? countLine(open.chat.count, limits.messages) : '';
  if (open && limits && open.chat.count >= limits.messages) return (
    <View style={[styles.box, styles.full, { borderColor: theme.edge, backgroundColor: theme.backgroundElement }]}>
      <View style={styles.flex}><T size="sm" bold>This chat is full: {count}.</T><T size="sm" tone="soft">It stays here to read. Start a new chat to go on.</T><SeePro when={problem} /></View>
      <Button icon="edit" onPress={() => page.go('')}>New chat</Button>
    </View>
  );
  const ready = text.trim() !== '' && !asking;
  return (
    <View style={styles.all}>
      {problem && <Warn>{problem}</Warn>}
      <View style={[styles.box, { borderColor: theme.edge, backgroundColor: theme.backgroundElement, boxShadow: theme.lift }]}>
        <TextInput ref={box} value={text} onChangeText={setText} multiline numberOfLines={1} maxLength={MOST} placeholder={open ? 'Ask something more' : 'Ask about your work'} placeholderTextColor={theme.textSecondary} accessibilityLabel="Your question. Enter sends it, Shift and Enter makes a new line."
          onKeyPress={(e) => { const k = e.nativeEvent as unknown as KeyboardEvent; if (k.key === 'Enter' && !k.shiftKey && !k.isComposing) { e.preventDefault(); send(); } }}
          style={[styles.input, { color: theme.text }]} />
        <View style={styles.tools}>
          <View style={styles.left}>
          <Pressable onPress={() => setMine(!mine)} accessibilityRole="switch" accessibilityState={{ checked: mine }} accessibilityLabel="Look in my personal entries too" hitSlop={4}
            style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.private, { backgroundColor: mine ? theme.accentBg : hovered ? theme.backgroundSelected : 'transparent' }]}>
            <Icon name={mine ? 'unlock' : 'lock'} size={14} color={mine ? theme.accentText : theme.textSecondary} />
            <T size="xs" style={{ color: mine ? theme.accentText : theme.textSecondary }}>{mine ? 'Personal entries included' : 'Personal entries left out'}</T>
          </Pressable>
          <InWords />
          </View>
          <Pressable onPress={send} disabled={!ready} accessibilityRole="button" accessibilityLabel="Send" accessibilityState={{ disabled: !ready }} {...({ title: 'Send (Enter)' } as object)}
            style={[styles.send, { backgroundColor: ready ? theme.text : theme.backgroundSelected }]}><Icon name="arrow-up" size={18} color={ready ? theme.background : theme.faint} /></Pressable>
        </View>
      </View>
      <Row style={styles.under}>
        <T size="xs" tone="soft" style={styles.note}>{text.length > MOST - 120 ? `${text.length} of ${MOST} characters` : 'Every answer shows the entries it comes from.'}</T>
        {count !== '' && <T size="xs" tone="soft" mono>{count}</T>}
      </Row>
    </View>
  );
}

const styles = StyleSheet.create({
  all: { gap: Spacing.two },
  flex: { flex: 1, minWidth: 200, gap: 2 },
  box: { borderWidth: 1, borderRadius: Radius.window, padding: Spacing.two },
  full: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.three, padding: Spacing.three },
  input: { fontSize: 16, lineHeight: 24, minHeight: 36, maxHeight: TALLEST, paddingHorizontal: Spacing.two, paddingVertical: 6, textAlignVertical: 'top', ...({ outlineStyle: 'none', resize: 'none' } as object) },
  tools: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  private: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32, paddingHorizontal: 9, borderRadius: Radius.control },
  send: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  left: { flexDirection: 'row', flexWrap: 'wrap', flexShrink: 1 },
  first: { padding: Spacing.three },
  under: { justifyContent: 'center', columnGap: Spacing.three },
  note: { textAlign: 'center' },
});
