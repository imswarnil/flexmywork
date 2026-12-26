// A project's pictures while they are being edited: add some, see each one arrive, write a caption,
// choose the cover, take one away, and put them in order. In the browser a picture is dragged to
// its new place; the two arrow buttons do the same from the keyboard and on a phone.
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, TextInput, View } from 'react-native';

import { Brand, Spacing } from '@/constants/theme';
import { FILE_RULES, type FileRow } from '@/data/next';
import { useTheme } from '@/hooks/use-theme';

import { FileButton, canPickFiles } from './file-button';
import { IconButton } from './popover';
import { Pill, Row, T } from './ui';
import { UploadRows, useUploads } from './upload';

export type Picture = { fileId: string; caption: string; url: string };
export const MAX_PICTURES = 12;

type Props = { pictures: Picture[]; cover: string; onChange: (pictures: Picture[], cover: string) => void; /** False when files are not switched on. */ canUpload: boolean };

export function GalleryEditor({ pictures, cover, onChange, canUpload }: Props) {
  const theme = useTheme();
  const now = useRef({ pictures, cover });
  useEffect(() => { now.current = { pictures, cover }; });
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const dragging = useRef<string | null>(null);
  // A picture that has just arrived is shown from the bytes that were sent, so it needs no second trip.
  const uploads = useUploads('project-image', (row: FileRow, sent: Blob) => {
    const { pictures: all, cover: c } = now.current;
    if (all.length >= MAX_PICTURES) return;
    const next = [...all, { fileId: row.id, caption: '', url: URL.createObjectURL(sent) }];
    now.current = { pictures: next, cover: c || row.id };
    onChange(next, c || row.id);
  });
  const room = MAX_PICTURES - pictures.length - uploads.items.filter((i) => !i.error).length;
  const move = (from: string, to: string) => {
    const all = [...pictures];
    const a = all.findIndex((p) => p.fileId === from), b = all.findIndex((p) => p.fileId === to);
    if (a < 0 || b < 0 || a === b) return;
    const [one] = all.splice(a, 1);
    all.splice(b, 0, one);
    onChange(all, cover);
  };
  const step = (id: string, by: number) => { const i = pictures.findIndex((p) => p.fileId === id); const to = pictures[i + by]; if (to) move(id, to.fileId); };
  const remove = (id: string) => { const all = pictures.filter((p) => p.fileId !== id); onChange(all, cover === id ? all[0]?.fileId ?? '' : cover); };
  // The browser's own drag and drop, put on the tile itself.
  const grip = (id: string) => (el: unknown) => {
    if (Platform.OS !== 'web' || !el) return;
    const node = el as HTMLElement;
    node.draggable = true;
    node.ondragstart = (e) => { dragging.current = id; setDrag(id); e.dataTransfer?.setData('text/plain', id); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'; };
    node.ondragover = (e) => { if (dragging.current && dragging.current !== id) { e.preventDefault(); setOver(id); } };
    node.ondragleave = () => setOver((o) => (o === id ? null : o));
    node.ondrop = (e) => { e.preventDefault(); if (dragging.current) move(dragging.current, id); dragging.current = null; setDrag(null); setOver(null); };
    node.ondragend = () => { dragging.current = null; setDrag(null); setOver(null); };
  };
  return (
    <View style={styles.wrap}>
      <Row style={styles.between}>
        <View style={styles.flex}><T size="xs" tone="soft">Pictures ({pictures.length} of {MAX_PICTURES})</T><T size="xs" tone="soft">{canUpload ? `${FILE_RULES['project-image'].says}. ${Platform.OS === 'web' ? 'Drag a picture to change the order.' : 'Use the arrows to change the order.'}` : 'Pictures are not switched on yet.'}</T></View>
        {canUpload && <FileButton name="project-pictures" quiet icon="image" multiple accept={FILE_RULES['project-image'].types} disabled={room <= 0 || !canPickFiles} onFiles={(files) => uploads.send(files.slice(0, Math.max(0, room)))}>Add pictures</FileButton>}
      </Row>
      <UploadRows items={uploads.items} onRetry={uploads.retry} onDismiss={uploads.dismiss} />
      {pictures.length > 0 && (
        <View style={styles.grid}>
          {pictures.map((p, i) => (
            <View key={p.fileId} ref={grip(p.fileId)} {...({ dataSet: { picture: p.fileId } } as object)} accessibilityLabel={`Picture ${i + 1} of ${pictures.length}${cover === p.fileId ? ', the cover' : ''}`}
              style={[styles.tile, { borderColor: over === p.fileId ? Brand.orange : cover === p.fileId ? theme.text : theme.line, backgroundColor: theme.background }, drag === p.fileId && styles.lifted]}>
              <Image source={{ uri: p.url }} style={styles.img} contentFit="cover" accessibilityLabel={p.caption || `Picture ${i + 1}`} />
              {cover === p.fileId && <View style={styles.badge}><Pill selected icon="star">Cover</Pill></View>}
              <TextInput value={p.caption} onChangeText={(caption) => onChange(pictures.map((x) => (x.fileId === p.fileId ? { ...x, caption } : x)), cover)} maxLength={200} placeholder="Caption (optional)" placeholderTextColor={theme.textSecondary} accessibilityLabel={`Caption for picture ${i + 1}`}
                style={[styles.caption, { color: theme.text, borderColor: theme.line }]} />
              <Row gap={0} style={styles.tools}>
                <IconButton size={30} icon="arrow-left" label={`Move picture ${i + 1} earlier`} onPress={i > 0 ? () => step(p.fileId, -1) : undefined} tone={i > 0 ? undefined : 'soft'} />
                <IconButton size={30} icon="arrow-right" label={`Move picture ${i + 1} later`} onPress={i < pictures.length - 1 ? () => step(p.fileId, 1) : undefined} tone={i < pictures.length - 1 ? undefined : 'soft'} />
                <View style={styles.flex} />
                {cover !== p.fileId && <IconButton size={30} icon="star" label={`Make picture ${i + 1} the cover`} onPress={() => onChange(pictures, p.fileId)} />}
                <IconButton size={30} icon="trash-2" label={`Remove picture ${i + 1}`} onPress={() => remove(p.fileId)} />
              </Row>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two },
  flex: { flex: 1, minWidth: 0, gap: 2 },
  between: { justifyContent: 'space-between', gap: Spacing.two, alignItems: 'flex-end' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two + 2 },
  tile: { width: 184, flexGrow: 1, maxWidth: 260, borderWidth: 1.5, borderRadius: 14, overflow: 'hidden', ...({ cursor: 'grab' } as object) },
  lifted: { opacity: 0.45 },
  img: { width: '100%', height: 116 },
  badge: { position: 'absolute', top: 8, left: 8 },
  caption: { borderTopWidth: 1, paddingVertical: 7, paddingHorizontal: Spacing.two + 2, fontSize: 14.5, ...({ outlineStyle: 'none' } as object) },
  tools: { paddingHorizontal: 4, paddingBottom: 4, flexWrap: 'nowrap' },
});
