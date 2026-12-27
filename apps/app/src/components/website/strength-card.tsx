// The checklist on the Content tab: what is there already, and what would make the page stronger, each with a way to do it.
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Button, Card, Label, Progress, Row, T } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import type { Parts } from './parts';
import { strength } from './strength';
import type { SiteDesk } from './use-site';

const FIRST = 3;
export function StrengthCard({ desk, parts, onTab }: { desk: SiteDesk; parts: Parts; onTab: (to: 'content' | 'chat') => void }) {
  const theme = useTheme(), router = useRouter();
  const [all, setAll] = useState(false);
  const tips = strength(desk.site, parts, desk.can), done = tips.filter((t) => t.done), open = tips.filter((t) => !t.done), shown = all ? [...open, ...done] : open.slice(0, FIRST);
  return (
    <Card>
      <Row style={styles.between}><Label>What would make it stronger</Label><T size="sm" tone="soft">{done.length} of {tips.length} done</T></Row>
      <Progress value={done.length / tips.length} />
      {open.length === 0 && !all && <T size="sm" tone="soft">Everything on our list is there.</T>}
      {shown.map((t) => (
        <View key={t.id} style={[styles.tip, { borderColor: theme.line }]}>
          <View style={[styles.mark, { borderColor: t.done ? Brand.teal : theme.edge, backgroundColor: t.done ? Brand.teal : 'transparent' }]}>{t.done && <Icon name="check" size={12} color="#fff" />}</View>
          <View style={styles.flex}><T size="sm" bold={!t.done} tone={t.done ? 'soft' : 'text'}>{t.say}</T>{!t.done && <T size="xs" tone="soft">{t.why}</T>}</View>
          {!t.done && 'to' in t.go && t.go.to === 'content' ? <T size="xs" tone="soft">Below, here</T> : !t.done && <Button quiet onPress={() => { if ('to' in t.go) onTab(t.go.to); else router.navigate(t.go.href as Href); }}>{t.act}</Button>}
        </View>
      ))}
      {(open.length > FIRST || done.length > 0) && <Row><T size="sm" bold accessibilityRole="button" accessibilityState={{ expanded: all }} onPress={() => setAll(!all)} style={styles.link}>{all ? 'Show less' : 'Show the whole list'}</T></Row>}
    </Card>
  );
}
const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  between: { justifyContent: 'space-between' },
  tip: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 2, borderTopWidth: 1, paddingTop: Spacing.two + 2 },
  mark: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  link: { textDecorationLine: 'underline', paddingVertical: 4 },
});
