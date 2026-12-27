// Ask your log: a chat whose answers are the person's own entries, word for word, each with its day. The chats
// before it are on the left, the conversation in the middle and the box to write in at the bottom. Only the middle
// scrolls. A guest asks the made-up log, in this browser. The pieces are in components/ask.
import { useState } from 'react';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';

import { Composer } from '@/components/ask/composer';
import { Conversation } from '@/components/ask/conversation';
import { History } from '@/components/ask/history';
import { useAsk } from '@/components/ask/use-ask';
import { IconButton, Sheet } from '@/components/popover';
import { T } from '@/components/ui';
import { BottomTabInset, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export default function Ask() {
  const theme = useTheme(), page = useAsk();
  const width = useWindowDimensions().width, wide = width >= 1100;
  const [showing, setShowing] = useState(false);
  return (
    <View style={[styles.page, { backgroundColor: theme.background }]}>
      {wide && <View role="navigation" aria-label="Your chats" style={[styles.side, { borderColor: theme.line }]}><History page={page} sheet={false} /></View>}
      <View style={styles.main}>
        {!wide && (
          <View style={[styles.head, { borderColor: theme.line }]}>
            <IconButton icon="clock" label="Your chats" onPress={() => setShowing(true)} />
            <T size="sm" bold numberOfLines={1} style={styles.title}>{page.open?.chat.title ?? (page.id ? 'Your chat' : 'New chat')}</T>
            <IconButton icon="edit" label="New chat" onPress={() => page.go('')} />
          </View>
        )}
        <Conversation page={page} />
        {!page.failed && <View style={styles.foot}><View style={styles.column}><Composer page={page} focus={Platform.OS === 'web' && wide} /></View></View>}
      </View>
      {!wide && <Sheet open={showing} onClose={() => setShowing(false)} title="Your chats" icon="message-circle" width={360}><History page={page} sheet onGo={() => setShowing(false)} /></Sheet>}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, minHeight: 0, flexDirection: 'row' },
  side: { width: 264, borderRightWidth: 1 },
  main: { flex: 1, minWidth: 0, minHeight: 0 },
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingHorizontal: Spacing.two, height: 48, borderBottomWidth: 1 },
  title: { flex: 1, minWidth: 0, textAlign: 'center' },
  foot: { alignItems: 'center', paddingHorizontal: Spacing.three, paddingTop: Spacing.one, paddingBottom: BottomTabInset + Spacing.two + 4 },
  column: { width: '100%', maxWidth: 760 },
});
