// Documents in folders. Folders can be made, renamed and put in order, and a document moved from
// one folder to another. Sample data; nothing is saved.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, Check, Divider, Field, Label, Pill, Row, Screen, Segmented, Split, T , soonInLive } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { FILES, FOLDERS, PACK, shortDay, size } from '@/data/sample';
import { useTheme } from '@/hooks/use-theme';

const SORTS = ['Newest', 'Name', 'Size', 'Type'] as const;
const VIEWS = ['Grid', 'List'] as const;
const TONE: Record<string, string> = { PDF: Brand.orange, Image: Brand.teal, Word: '#2456c9' };

function Documents() {
  const theme = useTheme();
  const [folders, setFolders] = useState(FOLDERS);
  const [docs, setDocs] = useState(FILES);
  const [folder, setFolder] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState('');
  const [moving, setMoving] = useState<string | null>(null);
  const [sort, setSort] = useState<(typeof SORTS)[number]>('Newest');
  const [view, setView] = useState<(typeof VIEWS)[number]>('Grid');
  const files = docs.filter((f) => !folder || f.folder === folder).sort((a, b) =>
    sort === 'Newest' ? a.daysAgo - b.daysAgo : sort === 'Name' ? a.name.localeCompare(b.name) : sort === 'Size' ? b.kb - a.kb : a.type.localeCompare(b.type) || a.name.localeCompare(b.name));
  const pick = (f: string | null) => { setFolder(f); setRenaming(false); };
  const create = () => {
    let fresh = 'New folder';
    for (let n = 2; folders.includes(fresh); n++) fresh = `New folder ${n}`;
    setFolders([...folders, fresh]); setFolder(fresh); setName(fresh); setRenaming(true);
  };
  const rename = () => {
    const to = name.trim();
    if (folder && to && to !== folder && !folders.includes(to)) {
      setFolders(folders.map((f) => (f === folder ? to : f)));
      setDocs(docs.map((d) => (d.folder === folder ? { ...d, folder: to } : d)));
      setFolder(to);
    }
    setRenaming(false);
  };
  const shift = (by: number) => {
    const i = folders.indexOf(folder ?? '');
    const to = i + by;
    if (i < 0 || to < 0 || to >= folders.length) return;
    const next = [...folders];
    [next[i], next[to]] = [next[to], next[i]];
    setFolders(next);
  };
  const move = (file: string, to: string) => { setDocs(docs.map((d) => (d.name === file ? { ...d, folder: to } : d))); setMoving(null); };
  const row = (f: string | null, n: number) => (
    <Pressable key={f ?? 'all'} onPress={() => pick(f)} accessibilityRole="button" style={[styles.folder, folder === f && { backgroundColor: theme.backgroundSelected }]}>
      <T size="sm">{f ? '▸' : '▾'}</T><T size="sm" bold={folder === f} style={styles.flex} numberOfLines={1}>{f ?? 'All documents'}</T><T size="xs" tone="soft">{n}</T>
    </Pressable>
  );
  const target = (d: { name: string; folder: string }, inList?: boolean) => moving === d.name && (
    <Row style={inList && styles.move}><T size="xs" tone="soft">Move to</T>{folders.filter((f) => f !== d.folder).map((f) => <Pill key={f} onPress={() => move(d.name, f)}>{f}</Pill>)}</Row>
  );
  return (
    <Screen title="Documents" lede="Offer letters, payslips and certificates in folders, private to you, ready when a new job asks for them." action={<Row><Button quiet onPress={create}>New folder</Button><Button>Upload</Button></Row>}>
      <Split sideWidth={300}
        side={<>
          <Card>
            <Label>Folders</Label>
            <View>
              {row(null, docs.length)}
              {folders.map((f) => row(f, docs.filter((x) => x.folder === f).length))}
            </View>
            {folder && (renaming ? (
              <Row style={styles.nowrap}><Field accessibilityLabel="Folder name" value={name} onChangeText={setName} onSubmitEditing={rename} autoFocus box={styles.flex} /><Button onPress={rename}>Save</Button></Row>
            ) : (
              <Row><Pill onPress={() => { setName(folder); setRenaming(true); }}>Rename</Pill><Pill onPress={() => shift(-1)}>↑ Move up</Pill><Pill onPress={() => shift(1)}>↓ Move down</Pill></Row>
            ))}
            <T size="xs" tone="soft">{folder ? 'Rename or reorder the folder you picked.' : 'Pick a folder to rename or reorder it.'} To move a document, press Move on it.</T>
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
        {files.length === 0 ? (
          <Card><T bold>Nothing in this folder yet</T><T size="sm" tone="soft">Upload a document, or press Move on one in another folder.</T></Card>
        ) : view === 'Grid' ? (
          <View style={styles.grid}>
            {files.map((d) => (
              <Card key={d.name} style={styles.doc}>
                <View style={[styles.sheet, { borderColor: theme.line, backgroundColor: theme.background }]}>
                  <View style={[styles.badge, { backgroundColor: TONE[d.type] }]}><T size="xs" bold style={styles.white}>{d.type}</T></View>
                  {[70, 90, 55].map((w, i) => <View key={i} style={[styles.rule, { width: `${w}%`, backgroundColor: theme.backgroundSelected }]} />)}
                </View>
                <T bold numberOfLines={1}>{d.name}</T>
                <T size="xs" tone="soft">{d.folder} · {shortDay(d.daysAgo)} · {size(d.kb)}</T>
                <Row><Pill selected={moving === d.name} onPress={() => setMoving(moving === d.name ? null : d.name)}>Move</Pill></Row>
                {target(d)}
              </Card>
            ))}
          </View>
        ) : (
          <Card pad={false}>
            <View style={styles.line}><T size="xs" tone="soft" style={styles.flex}>NAME</T><T size="xs" tone="soft" style={styles.col}>FOLDER</T><T size="xs" tone="soft" style={styles.small}>TYPE</T><T size="xs" tone="soft" style={styles.small}>ADDED</T><T size="xs" tone="soft" style={styles.small}>SIZE</T><View style={styles.small} /></View>
            {files.map((d) => (
              <View key={d.name}><Divider /><View style={styles.line}>
                <Row style={styles.flex}><Pill dot={TONE[d.type]}>{d.type}</Pill><T size="sm" bold numberOfLines={1}>{d.name}</T></Row>
                <T size="sm" tone="soft" style={styles.col} numberOfLines={1}>{d.folder}</T><T size="sm" tone="soft" style={styles.small}>{d.type}</T><T size="sm" tone="soft" style={styles.small}>{shortDay(d.daysAgo)}</T><T size="sm" tone="soft" style={styles.small}>{size(d.kb)}</T>
                <View style={styles.small}><Pill selected={moving === d.name} onPress={() => setMoving(moving === d.name ? null : d.name)}>Move</Pill></View>
              </View>{target(d, true)}</View>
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
  nowrap: { flexWrap: 'nowrap' },
  move: { paddingHorizontal: Spacing.three, paddingBottom: Spacing.two },
});

// No backend for this page yet: a signed-in person sees "Coming soon", never the sample person.
export default soonInLive(Documents, 'Documents');
