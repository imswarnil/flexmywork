// Text the API read from a web page, shown formatted. The API sends plain text with a few marks:
// "# " to "###### " for headings, blank lines between paragraphs, "- " and "1. " for list items.
// Nothing here is treated as HTML, so a page can never put markup or a script on our screen.
import { StyleSheet, View } from 'react-native';

import { Spacing } from '@/constants/theme';

import { T } from './ui';

export function PageText({ text }: { text: string }) {
  const lines = text.replace(/\r/g, '').split('\n');
  return (
    <View style={styles.page}>
      {lines.map((raw, i) => {
        const line = raw.trim();
        if (!line) return null;
        const head = /^(#{1,6})\s+(.*)$/.exec(line);
        if (head) return <T key={i} size={head[1].length === 1 ? 'lg' : 'md'} bold accessibilityRole="header" style={styles.head}>{head[2]}</T>;
        const item = /^(-|\d+\.)\s+(.*)$/.exec(line);
        if (item) return <View key={i} style={styles.item}><T size="sm" tone="soft" style={styles.mark}>{item[1] === '-' ? '\u2022' : item[1]}</T><T size="sm" style={styles.flex}>{item[2]}</T></View>;
        return <T key={i} size="sm" style={styles.para}>{line}</T>;
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: 6 },
  head: { marginTop: Spacing.two },
  para: { lineHeight: 21 },
  item: { flexDirection: 'row', gap: Spacing.two, paddingLeft: Spacing.one },
  mark: { minWidth: 14 },
  flex: { flex: 1 },
});
