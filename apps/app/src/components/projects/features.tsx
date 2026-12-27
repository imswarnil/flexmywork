// What a project has, each line with one of the project's pictures beside it when its person chose one.
import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Picture } from '@/components/gallery';
import { Icon } from '@/components/icon';
import { Drop, MenuItem } from '@/components/popover';
import { T } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import type { Feature } from '@/data/live';
import { useTheme } from '@/hooks/use-theme';

import { LinesField } from './fields';

export const MAX_FEATURES = 12;
type Shown = { fileId: string; url: string };

export function FeatureList({ features, images }: { features: Feature[]; images: Shown[] }) {
  const theme = useTheme();
  const urlOf = (f: Feature) => images.find((i) => i.fileId === f.fileId)?.url;
  if (!features.some(urlOf)) return <View style={styles.lines}>{features.map((f) => <View key={f.text} style={styles.line}><View style={[styles.bullet, { backgroundColor: theme.textSecondary }]} /><T style={styles.flex}>{f.text}</T></View>)}</View>;
  return (
    <View style={styles.grid}>
      {features.map((f) => { const url = urlOf(f); return (
        <View key={f.text} style={[styles.tile, { borderColor: theme.line }]}>
          {url ? <Image source={{ uri: url }} style={styles.shot} contentFit="cover" alt="" /> : <View style={[styles.shot, styles.none, { backgroundColor: theme.sunken }]}><Icon name="check" size={18} tone="soft" /></View>}
          <T size="sm" style={styles.words}>{f.text}</T>
        </View>
      ); })}
    </View>
  );
}

/** The lines as they are now, each keeping its picture: by its place while one is typed in, by its words when lines come and go. */
const relined = (old: Feature[], lines: string[]): Feature[] => lines.map((text, i) => ({ fileId: '', taskId: '', ...(lines.length === old.length ? old[i] : old.find((f) => f.text === text)), text }));

export function FeaturesField({ features, pictures, onChange, onPictures }: { features: Feature[]; pictures: Picture[]; onChange: (features: Feature[]) => void; /** Opens the part where pictures are added. */ onPictures: () => void }) {
  const theme = useTheme();
  const set = (i: number, fileId: string) => onChange(features.map((f, k) => (k === i ? { ...f, fileId } : f)));
  const said = features.map((f, i) => ({ f, i })).filter(({ f }) => f.text.trim());
  return (
    <View style={styles.lines}>
      <LinesField label="Features" lines={features.map((f) => f.text)} onChange={(lines) => onChange(relined(features, lines))} max={MAX_FEATURES} maxLength={200} placeholder="Like: Works without a connection" />
      {said.length > 0 && (pictures.length === 0
        ? <Pressable onPress={onPictures} accessibilityRole="button"><T size="sm" tone="soft">Add pictures to the project, and you can put one beside each feature.</T></Pressable>
        : <View style={styles.lines}>
          <T size="sm" tone="soft">A picture beside each feature, if you like</T>
          <View style={styles.picks}>
            {said.map(({ f, i }) => { const one = pictures.find((p) => p.fileId === f.fileId); return (
              <Drop key={i} bare width={260} hint={`Picture for ${f.text}`} label={
                <View style={[styles.pick, { borderColor: theme.edge, backgroundColor: theme.raised }]}>
                  {one ? <Image source={{ uri: one.url }} style={styles.thumb} contentFit="cover" alt="" /> : <View style={[styles.thumb, styles.none, { backgroundColor: theme.sunken }]}><Icon name="image" size={15} tone="soft" /></View>}
                  <T size="sm" numberOfLines={1} style={styles.flex}>{f.text}</T>
                </View>}
                menu={(close) => <>
                  <MenuItem selected={!one} icon="slash" onPress={() => { close(); set(i, ''); }}>No picture</MenuItem>
                  {pictures.map((p, n) => (
                    <Pressable key={p.fileId} onPress={() => { close(); set(i, p.fileId); }} accessibilityRole="menuitem" accessibilityLabel={p.caption || `Picture ${n + 1}`} style={styles.option}>
                      <Image source={{ uri: p.url }} style={styles.thumb} contentFit="cover" alt="" /><T size="sm" numberOfLines={2} style={styles.flex}>{p.caption || `Picture ${n + 1}`}</T>{p.fileId === f.fileId && <Icon name="check" size={15} tone="soft" />}
                    </Pressable>
                  ))}
                </>} />
            ); })}
          </View>
        </View>)}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  lines: { gap: Spacing.two },
  line: { flexDirection: 'row', gap: Spacing.two + 2 },
  bullet: { width: 5, height: 5, borderRadius: 3, marginTop: 10, marginHorizontal: 5 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two + 4 },
  tile: { flexGrow: 1, flexBasis: 190, maxWidth: 300, borderWidth: 1, borderRadius: Radius.control, overflow: 'hidden' },
  shot: { width: '100%', height: 110 },
  none: { alignItems: 'center', justifyContent: 'center' },
  words: { padding: Spacing.two + 4 },
  picks: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  pick: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderWidth: 1, borderRadius: Radius.control, padding: 5, paddingRight: Spacing.two + 4, width: 230 },
  thumb: { width: 44, height: 32, borderRadius: 6 },
  option: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: Spacing.two },
});
