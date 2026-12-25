import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, Check, Divider, Label, Pill, Row, Screen, Segmented, Split, T } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { FILES, FOLDERS, PACK, shortDay, size } from '@/data/sample';
import { useTheme } from '@/hooks/use-theme';

const SORTS = ['Newest', 'Name', 'Size', 'Type'] as const;
const VIEWS = ['Grid', 'List'] as const;
const TONE: Record<string, string> = { PDF: Brand.orange, Image: Brand.teal, Word: '#2456c9' };

export default function Documents() {
  const theme = useTheme();
  const [folder, setFolder] = useState<string | null>(null);
  const [sort, setSort] = useState<(typeof SORTS)[number]>('Newest');
  const [view, setView] = useState<(typeof VIEWS)[number]>('Grid');
  const files = FILES.filter((f) => !folder || f.folder === folder).sort((a, b) =>
    sort === 'Newest' ? a.daysAgo - b.daysAgo : sort === 'Name' ? a.name.localeCompare(b.name) : sort === 'Size' ? b.kb - a.kb : a.type.localeCompare(b.type) || a.name.localeCompare(b.name));
  const Folder = ({ name, n }: { name: string | null; n: number }) => (
    <Pressable onPress={() => setFolder(name)} accessibilityRole="button" style={[styles.folder, folder === name && { backgroundColor: theme.backgroundSelected }]}>
      <T size="sm">{name ? '▸' : '▾'}</T><T size="sm" bold={folder === name} style={styles.flex}>{name ?? 'All documents'}</T><T size="xs" tone="soft">{n}</T>
    </Pressable>
  );
  return (
    <Screen title="Documents" lede="Offer letters, payslips and certificates in folders, private to you, ready when a new job asks for them." action={<Row><Button quiet>New folder</Button><Button>Upload</Button></Row>}>
      <Split sideWidth={300}
        side={<>
          <Card>
            <Label>Folders</Label>
            <View>
              <Folder name={null} n={FILES.length} />
              {FOLDERS.map((f) => <Folder key={f} name={f} n={FILES.filter((x) => x.folder === f).length} />)}
            </View>
            <T size="xs" tone="soft">Drag a document onto a folder to move it.</T>
          </Card>
          <Card>
            <Label>Pack for a new job</Label>
            {PACK.map(([what, has]) => <Check key={what} done={has}>{what}{has ? '' : '  ·  one missing'}</Check>)}
            <Button>Download as one file</Button>
          </Card>
          <Card><Label>Private</Label><T size="sm" tone="soft">Kept in your own locked space. Only you can open these, and they are never used to write a resume unless you say so.</T></Card>
        </>}>
        <Row style={styles.between}>
          <View><T size="lg" bold>{folder ?? 'All documents'}</T><T size="xs" tone="soft">{files.length} {files.length === 1 ? 'document' : 'documents'} · {size(files.reduce((n, f) => n + f.kb, 0))}</T></View>
          <Row><T size="sm" tone="soft">Sort by</T><Segmented options={SORTS} value={sort} onChange={setSort} /><Segmented options={VIEWS} value={view} onChange={setView} /></Row>
        </Row>
        {view === 'Grid' ? (
          <View style={styles.grid}>
            {files.map((d) => (
              <Card key={d.name} style={styles.doc}>
                <View style={[styles.sheet, { borderColor: theme.line, backgroundColor: theme.background }]}>
                  <View style={[styles.badge, { backgroundColor: TONE[d.type] }]}><T size="xs" bold style={styles.white}>{d.type}</T></View>
                  {[70, 90, 55].map((w, i) => <View key={i} style={[styles.rule, { width: `${w}%`, backgroundColor: theme.backgroundSelected }]} />)}
                </View>
                <T bold numberOfLines={1}>{d.name}</T>
                <T size="xs" tone="soft">{d.folder} · {shortDay(d.daysAgo)} · {size(d.kb)}</T>
              </Card>
            ))}
          </View>
        ) : (
          <Card pad={false}>
            <View style={styles.line}><T size="xs" tone="soft" style={styles.flex}>NAME</T><T size="xs" tone="soft" style={styles.col}>FOLDER</T><T size="xs" tone="soft" style={styles.small}>TYPE</T><T size="xs" tone="soft" style={styles.small}>ADDED</T><T size="xs" tone="soft" style={styles.small}>SIZE</T></View>
            {files.map((d) => (
              <View key={d.name}><Divider /><View style={styles.line}>
                <Row style={styles.flex}><Pill dot={TONE[d.type]}>{d.type}</Pill><T size="sm" bold numberOfLines={1}>{d.name}</T></Row>
                <T size="sm" tone="soft" style={styles.col} numberOfLines={1}>{d.folder}</T><T size="sm" tone="soft" style={styles.small}>{d.type}</T><T size="sm" tone="soft" style={styles.small}>{shortDay(d.daysAgo)}</T><T size="sm" tone="soft" style={styles.small}>{size(d.kb)}</T>
              </View></View>
            ))}
          </Card>
        )}
      </Split>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  between: { justifyContent: 'space-between', gap: Spacing.three },
  folder: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: 7, paddingHorizontal: Spacing.two, borderRadius: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  doc: { flexGrow: 1, flexBasis: 200, maxWidth: 320 },
  sheet: { height: 96, borderWidth: 1, borderRadius: 10, padding: Spacing.two + 4, gap: 7, justifyContent: 'flex-end' },
  badge: { position: 'absolute', top: 10, left: 12, borderRadius: 5, paddingHorizontal: 6, paddingVertical: 1 },
  white: { color: '#fff' },
  rule: { height: 6, borderRadius: 3 },
  line: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.two + 2, paddingHorizontal: Spacing.three },
  col: { width: 170 },
  small: { width: 70 },
});
