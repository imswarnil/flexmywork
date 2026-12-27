// Why something is worth learning: the saved jobs, companies followed and goals that ask for it, by name. Pressing one opens it.
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import type { IconName } from '@/components/icon';
import { Pill, Row, T } from '@/components/ui';
import type { Reason } from '@/data/upskill';

const LOOK: Record<Reason['kind'], { icon: IconName; href?: '/jobs' | '/jobs?view=companies' | '/goals' }> = { job: { icon: 'briefcase', href: '/jobs' }, watch: { icon: 'star', href: '/jobs?view=companies' }, goal: { icon: 'flag', href: '/goals' }, self: { icon: 'user' } };

export function Reasons({ reasons, most = 3, onLeave }: { reasons: Reason[]; most?: number; onLeave?: () => void }) {
  const router = useRouter();
  if (!reasons.length) return null;
  return (
    <Row gap={6}>
      {reasons.slice(0, most).map((r, i) => { const { icon, href } = LOOK[r.kind]; return <View key={i} style={styles.one}><Pill icon={icon} onPress={href ? () => { onLeave?.(); router.navigate(href); } : undefined}>{r.label}</Pill></View>; })}
      {reasons.length > most && <T size="xs" tone="soft">and {reasons.length - most} more</T>}
    </Row>
  );
}
const styles = StyleSheet.create({ one: { maxWidth: '100%' } });
