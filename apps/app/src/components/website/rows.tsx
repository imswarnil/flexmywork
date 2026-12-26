// A list whose rows can be put in another order. On a phone app each row has an up and a down button;
// the web has a grip to drag (`rows.web.tsx`).
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui';
import { Spacing } from '@/constants/theme';

export type OrderRow = { id: string; label: string; /** Left where it is: no way to move it. */ fixed?: boolean; body: ReactNode };
export type RowsProps = { rows: OrderRow[]; group: string; /** The ids that can move, in their new order. */ onOrder: (ids: string[]) => void };
export function Rows({ rows, onOrder }: RowsProps) {
  const ids = rows.filter((r) => !r.fixed).map((r) => r.id);
  const move = (id: string, by: number) => { const at = ids.indexOf(id), next = [...ids]; next.splice(at, 1); next.splice(at + by, 0, id); onOrder(next); };
  return (
    <View style={styles.list}>
      {rows.map((r) => (
        <View key={r.id} style={styles.row}>
          <View style={styles.body}>{r.body}</View>
          {!r.fixed && ids.length > 1 && <><Button quiet icon="arrow-up" label={`Move ${r.label} up`} disabled={ids[0] === r.id} onPress={() => move(r.id, -1)} /><Button quiet icon="arrow-down" label={`Move ${r.label} down`} disabled={ids[ids.length - 1] === r.id} onPress={() => move(r.id, 1)} /></>}
        </View>
      ))}
    </View>
  );
}
const styles = StyleSheet.create({ list: { gap: Spacing.two }, row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one }, body: { flex: 1, minWidth: 0 } });
