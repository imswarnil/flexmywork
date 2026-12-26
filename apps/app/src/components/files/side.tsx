// Above and under the files: the path back up, and how much space is used.
import { Fragment } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Card, Label, Progress, Row, T } from '@/components/ui';
import type { Folder, Space } from '@/data/documents';
import { sizeText } from '@/data/next';

import { ALL, SOON, pathOf, starterIn } from './rules';

/** Documents / Payslips / This year. Every step can be pressed, and things can be dropped on it. */
export function Crumbs({ folders, place, onGo }: { folders: Folder[]; place: string; onGo: (place: string) => void }) {
  const special = place === ALL ? 'All files' : place === SOON ? 'Runs out soon' : starterIn(place)?.name;
  const steps = [{ id: '', name: 'Documents' }, ...(special ? [{ id: place, name: special }] : pathOf(folders, place))];
  return (
    <Row gap={2} accessibilityLabel="Where you are" role="navigation" style={styles.crumbs}>
      {steps.map((s, i) => {
        const last = i === steps.length - 1;
        return (
          <Fragment key={s.id}>
            {i > 0 && <Icon name="chevron-right" size={14} tone="soft" />}
            <Pressable onPress={() => onGo(s.id)} disabled={last} accessibilityRole="button" aria-current={last ? 'page' : undefined} style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.crumb, hovered && !last && styles.under]} {...({ dataSet: last ? {} : { into: s.id } } as object)}>
              <T size={last ? 'lg' : 'sm'} bold={last} tone={last ? 'text' : 'soft'} numberOfLines={1}>{s.name}</T>
            </Pressable>
          </Fragment>
        );
      })}
    </Row>
  );
}

export function SpaceUsed({ space, note, bare }: { space: Space; note?: string; bare?: boolean }) {
  const part = space.used / space.max;
  const body = <><Row style={styles.between}><Label>Space</Label><T size="xs" tone="soft">{space.used ? sizeText(space.used) : 'None'} of {sizeText(space.max).replace('.0', '')}</T></Row><Progress value={Math.max(part, space.used ? 0.01 : 0)} color={part > 0.9 ? '#ff5a1f' : undefined} />{part > 0.9 && <T size="xs" tone="soft">Nearly full. Remove what you no longer need.</T>}{note && <T size="xs" tone="soft">{note}</T>}</>;
  return bare ? <View style={styles.space}>{body}</View> : <Card style={styles.space}>{body}</Card>;
}

const styles = StyleSheet.create({
  crumbs: { flexShrink: 1, minWidth: 0, marginLeft: -5 },
  crumb: { paddingVertical: 3, paddingHorizontal: 5, borderRadius: 8, maxWidth: 260 },
  under: { opacity: 0.7 },
  between: { justifyContent: 'space-between' },
  space: { gap: 6 },
});
