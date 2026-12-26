// One folder, one document or one placeholder, as a tile or as a row. On the web the pointer and the
// keyboard are read from the `data-*` marks by desk.web.ts; on a phone a tap opens and a long press picks.
import { useRef, type ComponentRef, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { IconButton } from '@/components/popover';
import { Row, T } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import type { Doc, Folder } from '@/data/documents';
import { DOC_KIND_NAME } from '@/data/more';
import { sizeText, type FileRow } from '@/data/next';
import { useTheme } from '@/hooks/use-theme';

import { ExpiryMark, FolderArt, FolderBadge, FolderOutline, KindBadge, PaperArt, dayText, today } from './art';
import type { Point } from './desk';
import { RenameBox } from './menu';
import { expiryOf, starterPlace, typeName, type Starter } from './rules';
import { docKey, folderKey, things } from './use-files';

const web = Platform.OS === 'web';
const cell = { role: 'gridcell' } as object;   // React Native's own list of roles does not know it
export type Hands = {
  picked: Set<string>; /** The one the Tab key reaches. */ reach: string | undefined; /** Tick boxes stay in view. */ picking: boolean; renaming: string | null; narrow: boolean;
  onTick: (key: string) => void; onMore: (key: string, at: Point) => void; onRenamed: (key: string, name: string | null) => void; onOpen: (key: string) => void; onHold: (key: string) => void;
};

/** The frame every folder and document sits in: what a screen reader hears, the tick box and the "more" button. */
function Item({ id, says, into, hands, row, children }: { id: string; says: string; into?: string; hands: Hands; row?: boolean; children: ReactNode }) {
  const theme = useTheme();
  const more = useRef<ComponentRef<typeof View>>(null);
  const on = hands.picked.has(id), Shell = (web ? View : Pressable) as typeof View;
  const name = says.split(',')[0];
  const press = web ? {} : { onPress: () => (hands.picking ? hands.onTick(id) : hands.onOpen(id)), onLongPress: () => hands.onHold(id) };
  const tick = (
    <Pressable onPress={() => hands.onTick(id)} accessibilityRole="checkbox" aria-checked={on} accessibilityLabel={`Select ${name}`} hitSlop={6} {...({ tabIndex: hands.picking && hands.reach === id ? 0 : -1, dataSet: { quiet: 'tick' } } as object)}
      style={[styles.tick, !row && styles.tickTile, row && !hands.picking && hands.narrow && styles.gone, { borderColor: on ? Brand.teal : theme.textSecondary, backgroundColor: on ? Brand.teal : theme.backgroundElement }]}>
      {on && <Icon name="check" size={13} color="#fff" />}
    </Pressable>
  );
  return (
    <Shell role="row" aria-label={says} aria-selected={on} {...press} {...({ tabIndex: hands.reach === id ? 0 : -1, dataSet: { key: id, ...(into === undefined ? {} : { into }) } } as object)}
      style={[row ? styles.row : styles.tile, { borderColor: on ? Brand.orange : row ? 'transparent' : theme.line, backgroundColor: on ? theme.backgroundSelected : row ? 'transparent' : theme.backgroundElement }]}>
      {row && tick}
      {children}
      {!row && tick}
      <View {...({ dataSet: { quiet: 'more' } } as object)} style={!row && styles.moreTile}>
        <IconButton ref={more} icon="more-vertical" size={30} label={`More for ${name}`} onPress={() => more.current?.measureInWindow((x: number, y: number, w: number, h: number) => hands.onMore(id, { x, y, w, h }))} />
      </View>
    </Shell>
  );
}
const Name = ({ id, name, hands, lines = 2 }: { id: string; name: string; hands: Hands; lines?: number }) => (hands.renaming === id ? <RenameBox name={name} onDone={(v) => hands.onRenamed(id, v)} /> : <T size="sm" bold numberOfLines={lines}>{name}</T>);

export type FolderInfo = { folder: Folder; files: number; folders: number; where?: string };
export function FolderItem({ info, hands, row }: { info: FolderInfo; hands: Hands; row?: boolean }) {
  const { folder, files, folders, where } = info, id = folderKey(folder.id);
  const holds = files + folders === 0 ? 'Empty' : [folders && things(folders, 'folder'), files && things(files)].filter(Boolean).join(', ');
  const name = <Name id={id} name={folder.name} hands={hands} lines={1} />;
  return (
    <Item id={id} into={folder.id} hands={hands} row={row} says={`${folder.name}, folder, ${holds}`}>
      {row
        ? <><FolderBadge name={folder.name} /><View {...cell} style={styles.flex}>{name}<T size="xs" tone="soft" numberOfLines={1}>{where ? `${where} · ${holds}` : holds}</T></View>{!hands.narrow && <><T size="xs" tone="soft" style={styles.colKind}>Folder</T><View style={styles.colDate} /><View style={styles.colSize} /></>}</>
        : <View {...cell} style={styles.fill}><FolderArt name={folder.name} full={files + folders > 0} /><View style={styles.words}>{name}<T size="xs" tone="soft" numberOfLines={1}>{where ?? holds}</T></View></View>}
    </Item>
  );
}

export function DocItem({ doc, file, where, hands, row }: { doc: Doc; file?: FileRow; where?: string; hands: Hands; row?: boolean }) {
  const id = docKey(doc.id), type = doc.fileId ? typeName(file?.type) : doc.link ? 'Link' : 'No file';
  const size = file ? sizeText(file.size) : '', added = dayText(doc.createdAt), ends = expiryOf(doc.expires, today());
  const says = [doc.name, DOC_KIND_NAME[doc.kind], type, size, `added ${added}`, ends && ends.state !== 'later' ? ends.says : ''].filter(Boolean).join(', ');
  const name = <Name id={id} name={doc.name} hands={hands} lines={row ? 1 : 2} />;
  if (row) return (
    <Item id={id} hands={hands} row says={says}>
      <KindBadge kind={doc.kind} />
      <View {...cell} style={styles.flex}>
        {name}
        <T size="xs" tone="soft" numberOfLines={1}>{hands.narrow ? [DOC_KIND_NAME[doc.kind], size || type, where ?? added].filter(Boolean).join(' · ') : [type, where].filter(Boolean).join(' · ')}</T>
        {hands.narrow && <ExpiryMark expires={doc.expires} />}
      </View>
      {!hands.narrow && <><View><ExpiryMark expires={doc.expires} /></View><T size="xs" tone="soft" style={styles.colKind}>{DOC_KIND_NAME[doc.kind]}</T><T size="xs" tone="soft" style={styles.colDate}>{added}</T><T size="xs" tone="soft" style={styles.colSize}>{size}</T></>}
    </Item>
  );
  return (
    <Item id={id} hands={hands} says={says}>
      <View {...cell} style={styles.fill}>
        <PaperArt kind={doc.kind} says={type} />
        <View style={styles.words}>
          {name}
          <T size="xs" tone="soft" numberOfLines={1}>{[DOC_KIND_NAME[doc.kind], where ?? (size || added)].join(' · ')}</T>
          <ExpiryMark expires={doc.expires} />
        </View>
      </View>
    </Item>
  );
}

/** A folder that is not there yet. Opening it says what belongs in it; the first file makes it real. */
export function StarterItem({ starter, onOpen, row }: { starter: Starter; onOpen: () => void; row?: boolean }) {
  const theme = useTheme(), place = starterPlace(starter.name);
  return (
    <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={`${starter.name}, a suggested folder. For: ${starter.holds}`} {...({ dataSet: { place, into: place } } as object)}
      style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [row ? styles.row : styles.tile, styles.ghost, { borderColor: hovered ? theme.textSecondary : row ? 'transparent' : theme.line }]}>
      {row
        ? <><FolderBadge name={starter.name} starter /><View style={styles.flex}><T size="sm" tone="soft" bold>{starter.name}</T><T size="xs" tone="soft" numberOfLines={1}>{starter.holds}</T></View><Icon name="plus" size={16} tone="soft" /></>
        : <><FolderOutline starter={starter} /><View style={styles.words}><T size="sm" tone="soft" bold numberOfLines={1}>{starter.name}</T><T size="xs" tone="soft" numberOfLines={2}>{starter.holds}</T></View></>}
    </Pressable>
  );
}

/** Tiles in even columns, or rows one under another. `after` joins the same columns but is not part of the
 *  things that can be selected: the placeholders, which are buttons. */
export function Shelf({ children, row, label, after }: { children?: ReactNode; row: boolean; label: string; after?: ReactNode }) {
  const part = row ? styles.rows : web ? ({ display: 'contents' } as object) : styles.tiles;
  return (
    <View style={row ? styles.rows : styles.tiles}>
      {children != null && <View role="grid" aria-label={label} {...({ 'aria-multiselectable': true } as object)} style={part}>{children}</View>}
      {after != null && <View role="group" aria-label="Suggested folders" style={part}>{after}</View>}
    </View>
  );
}
/** The words over a list; press one to order by it, press again to turn it round. */
export function ListHead({ sort, flip, onSort }: { sort: string; flip: boolean; onSort: (s: 'Name' | 'Kind' | 'Newest' | 'Size') => void }) {
  const theme = useTheme();
  const col = (key: 'Name' | 'Kind' | 'Newest' | 'Size', text: string, style: object) => (
    <Pressable onPress={() => onSort(key)} accessibilityRole="button" accessibilityLabel={`Order by ${text.toLowerCase()}`} aria-pressed={sort === key} style={style}>
      <Row gap={3}><T size="xs" tone={sort === key ? 'text' : 'soft'} bold={sort === key}>{text}</T>{sort === key && <Icon name={flip ? 'chevron-up' : 'chevron-down'} size={12} />}</Row>
    </Pressable>
  );
  return <View style={[styles.listHead, { borderColor: theme.line }]}>{col('Name', 'Name', styles.flex)}{col('Kind', 'Kind', styles.colKind)}{col('Newest', 'Added', styles.colDate)}{col('Size', 'Size', styles.colSize)}</View>;
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  fill: { gap: Spacing.two + 2, flexGrow: 1 },
  gone: { display: 'none' },
  tiles: web ? ({ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(172px, 1fr))', gap: 14 } as object) : { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  rows: { gap: 2 },
  tile: { borderWidth: 1.5, borderRadius: 16, padding: 10, minWidth: 0, ...(web ? {} : { width: 172 }) },
  ghost: { gap: Spacing.two + 2, borderStyle: 'dashed', backgroundColor: 'transparent' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 4, borderWidth: 1.5, borderRadius: 12, paddingVertical: 7, paddingHorizontal: Spacing.two, minHeight: 52 },
  words: { gap: 3, paddingHorizontal: 2, minWidth: 0 },
  tick: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  tickTile: { position: 'absolute', left: 16, top: 16 },
  moreTile: { position: 'absolute', right: 12, top: 12 },
  colKind: { width: 84 },
  colDate: { width: 92 },
  colSize: { width: 62 },
  listHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 4, borderBottomWidth: 1, paddingBottom: 6, paddingLeft: 86, paddingRight: 52 },
});
