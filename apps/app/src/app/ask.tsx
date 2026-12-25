import { StyleSheet, TextInput, View } from 'react-native';

import { Button, Card, Label, Pill, Row, Screen, Split, T } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { ASK, shortDay } from '@/data/sample';
import { useStore } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';

export default function Ask() {
  const theme = useTheme();
  const { entries } = useStore();
  const day = (id: string) => { const e = entries.find((x) => x.id === id); return e ? shortDay(e.daysAgo) : ''; };
  return (
    <Screen title="Ask your log" lede="Answers come only from what you wrote. Every line shows the entry it came from.">
      <Split
        side={<>
          <Card><Label>Try asking</Label>{ASK.ideas.map((q) => <Pill key={q}>{q}</Pill>)}</Card>
          <Card>
            <Label>How it answers</Label>
            <T size="sm" tone="soft">It searches your own entries, then writes from those. If your log does not say it, the answer does not either.</T>
          </Card>
        </>}>
        <View style={[styles.question, { backgroundColor: theme.text }]}><T style={{ color: theme.background }}>{ASK.question}</T></View>
        <Card>
          <Row><View style={styles.spark}><T size="xs" bold style={{ color: '#fff' }}>✦</T></View><Label>From your log</Label></Row>
          <T>{ASK.answer}</T>
          {ASK.points.map((p, i) => (
            <Row key={p.from} style={styles.point} gap={Spacing.two + 2}>
              <T bold tone="soft">{i + 1}</T>
              <View style={styles.flex}><T>{p.text}</T><Row><Pill dot={Brand.orange}>entry of {day(p.from)}</Pill></Row></View>
            </Row>
          ))}
          <View style={[styles.none, { borderColor: theme.line }]}><T size="sm" tone="soft">{ASK.none}</T></View>
          <Row><Button quiet>Copy</Button><Button quiet>Use in a résumé</Button></Row>
        </Card>
        <Card style={styles.ask}>
          <TextInput placeholder="Ask about your work…" placeholderTextColor={theme.textSecondary} accessibilityLabel="Ask your log" style={[styles.input, { color: theme.text }]} />
          <Button>Ask</Button>
        </Card>
      </Split>
    </Screen>
  );
}

const styles = StyleSheet.create({
  question: { alignSelf: 'flex-end', maxWidth: 520, borderRadius: 18, borderBottomRightRadius: 6, paddingVertical: Spacing.two + 2, paddingHorizontal: Spacing.three },
  spark: { width: 22, height: 22, borderRadius: 11, backgroundColor: Brand.orange, alignItems: 'center', justifyContent: 'center' },
  point: { alignItems: 'flex-start', flexWrap: 'nowrap' },
  flex: { flex: 1, gap: 6 },
  none: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 12, padding: Spacing.two + 2 },
  ask: { flexDirection: 'row', alignItems: 'center' },
  input: { flex: 1, fontSize: 15, paddingVertical: Spacing.one, ...({ outlineStyle: 'none' } as object) },
});
