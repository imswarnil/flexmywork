import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Card, Check, Label, Pill, Row, Screen, Split, T } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { DOCS, PACK } from '@/data/sample';
import { useTheme } from '@/hooks/use-theme';

const TONE: Record<string, string> = { Offer: Brand.orange, Payslip: Brand.teal, Certificate: Brand.sun, Identity: '#7b7f88' };

export default function Documents() {
  const theme = useTheme();
  const [kind, setKind] = useState<string | null>(null);
  const kinds = [...new Set(DOCS.map((d) => d.kind))];
  return (
    <Screen title="Documents" lede="Offer letters, payslips and certificates in one private place, ready when a new job asks for them." action={<Button>Upload</Button>}>
      <Split
        side={<>
          <Card>
            <Label>Pack for a new job</Label>
            <T size="sm" tone="soft">What employers usually ask for when you join.</T>
            {PACK.map(([what, has]) => <Check key={what} done={has}>{what}{has ? '' : '  ·  one missing'}</Check>)}
            <Button>Download as one file</Button>
          </Card>
          <Card><Label>Private</Label><T size="sm" tone="soft">Only you can open these. They are never used to write a résumé unless you say so.</T></Card>
        </>}>
        <Row>
          <Pill selected={!kind} onPress={() => setKind(null)}>All {DOCS.length}</Pill>
          {kinds.map((k) => <Pill key={k} dot={TONE[k]} selected={kind === k} onPress={() => setKind(kind === k ? null : k)}>{k}</Pill>)}
        </Row>
        <View style={styles.grid}>
          {DOCS.filter((d) => !kind || d.kind === kind).map((d) => (
            <Card key={d.name} style={styles.doc}>
              <View style={[styles.sheet, { borderColor: theme.line, backgroundColor: theme.background }]}>
                <View style={[styles.corner, { backgroundColor: TONE[d.kind] }]} />
                {[70, 90, 55].map((w, i) => <View key={i} style={[styles.rule, { width: `${w}%`, backgroundColor: theme.backgroundSelected }]} />)}
              </View>
              <T bold numberOfLines={1}>{d.name}</T>
              <T size="xs" tone="soft">{d.kind} · {d.added} · {d.size}</T>
            </Card>
          ))}
        </View>
      </Split>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  doc: { flexGrow: 1, flexBasis: 200, maxWidth: 320 },
  sheet: { height: 96, borderWidth: 1, borderRadius: 10, padding: Spacing.two + 4, gap: 7, justifyContent: 'flex-end' },
  corner: { position: 'absolute', top: 10, left: 12, width: 22, height: 6, borderRadius: 3 },
  rule: { height: 6, borderRadius: 3 },
});
