// One card of the plan, opened: everything on it, its pictures, and the entries of the log that belong to it.
import { Image } from 'expo-image';
import { useRef, useState, useEffect } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { DateField } from '@/components/date-field';
import { FileButton, canPickFiles } from '@/components/file-button';
import { Choice, RemoveAsk } from '@/components/forms';
import { Picker } from '@/components/picker';
import { Cols, IconButton, Sheet } from '@/components/popover';
import { Button, Field, Pill, Row, T, Warn } from '@/components/ui';
import { UploadRows, useUploads } from '@/components/upload';
import { Radius, Spacing } from '@/constants/theme';
import { FILE_RULES } from '@/data/next';
import { COLUMNS, COLUMN_NAME, SIZES, type Column, type Size, type Task, type TaskDraft, type TaskPicture } from '@/data/project-plan';
import { dayLabel, type Entry } from '@/data/sample';
import { useTheme } from '@/hooks/use-theme';

const MOST = 4;
const SIZE_NAME: Record<Size, string> = { small: 'Small', medium: 'Medium', large: 'Large' };

function Pictures({ pictures, onChange, canUpload }: { pictures: TaskPicture[]; onChange: (p: TaskPicture[]) => void; canUpload: boolean }) {
  const theme = useTheme(), now = useRef(pictures);
  useEffect(() => { now.current = pictures; });
  const uploads = useUploads('project-image', (row, sent) => { if (now.current.length >= MOST) return; const next = [...now.current, { fileId: row.id, caption: '', url: URL.createObjectURL(sent) }]; now.current = next; onChange(next); });
  const room = MOST - pictures.length - uploads.items.filter((i) => !i.error).length;
  return (
    <View style={styles.part}>
      <Row style={styles.between}>
        <View style={styles.flex}><T size="sm">Pictures</T><T size="xs" tone="soft">{canUpload ? `Up to ${MOST}. ${FILE_RULES['project-image'].says}.` : 'Pictures are not switched on.'}</T></View>
        {canUpload && <FileButton name="task-pictures" quiet icon="image" multiple accept={FILE_RULES['project-image'].types} disabled={room <= 0 || !canPickFiles} onFiles={(files) => uploads.send(files.slice(0, Math.max(0, room)))}>Add</FileButton>}
      </Row>
      <UploadRows items={uploads.items} onRetry={uploads.retry} onDismiss={uploads.dismiss} />
      <View style={styles.shots}>
        {pictures.map((p, i) => (
          <View key={p.fileId} style={[styles.shot, { borderColor: theme.line }]}>
            <Image source={{ uri: p.url }} style={styles.img} contentFit="cover" accessibilityLabel={p.caption || `Picture ${i + 1}`} />
            <Row gap={0} style={styles.nowrap}>
              <TextInput value={p.caption} onChangeText={(caption) => onChange(pictures.map((x) => (x.fileId === p.fileId ? { ...x, caption } : x)))} maxLength={200} placeholder="Caption" placeholderTextColor={theme.textSecondary} accessibilityLabel={`Caption of picture ${i + 1}`} style={[styles.caption, { color: theme.text }]} />
              <IconButton size={32} icon="trash-2" label={`Remove picture ${i + 1}`} onPress={() => onChange(pictures.filter((x) => x.fileId !== p.fileId))} />
            </Row>
          </View>
        ))}
      </View>
    </View>
  );
}

export function TaskSheet({ task, entries, canUpload, featured, onSave, onRemove, onFeature, onClose }: {
  task: Task; /** The person's own, the project's first. */ entries: Entry[]; canUpload: boolean; /** It is on the case study already. */ featured: boolean;
  onSave: (change: TaskDraft) => Promise<string | null>; onRemove: () => Promise<string | null>; onFeature: () => void; onClose: () => void;
}) {
  const [f, setF] = useState(task), [saving, setSaving] = useState(false), [problem, setProblem] = useState<string | null>(null);
  const set = (patch: Partial<Task>) => setF((now) => ({ ...now, ...patch }));
  const flip = (id: string) => set({ entryIds: f.entryIds.includes(id) ? f.entryIds.filter((x) => x !== id) : f.entryIds.length < 10 ? [...f.entryIds, id] : f.entryIds });
  const save = async () => {
    if (!f.title.trim()) return setProblem('A card needs a title.');
    setSaving(true); setProblem(null);
    const said = await onSave({ projectId: task.projectId, id: task.id, title: f.title.trim(), problem: f.problem.trim(), note: f.note.trim(), size: f.size, due: f.due, pictures: f.pictures.map(({ fileId, caption }) => ({ fileId, caption: caption.trim() })), entryIds: f.entryIds, ...(f.column === task.column ? {} : { column: f.column }) });
    setSaving(false);
    if (said) setProblem(said); else onClose();
  };
  return (
    <Sheet open onClose={onClose} title="Card" icon="clipboard" width={900} foot={<Row><Button onPress={save} disabled={saving}>{saving ? 'Saving.' : 'Save'}</Button><Button quiet onPress={onClose}>Cancel</Button></Row>}>
      <View style={styles.sheet}>
        {problem && <Warn>{problem}</Warn>}
        <Cols sideWidth={340} side={<>
          <Choice<Column> label="Where it stands" options={COLUMNS} names={(c) => COLUMN_NAME[c]} value={f.column} onChange={(c) => { if (c) set({ column: c }); }} />
          <Row gap={Spacing.three} style={styles.top}>
            <Choice<Size> label="Size" none="Not said" options={SIZES} names={(s) => SIZE_NAME[s]} value={f.size} onChange={(size) => set({ size })} />
            <DateField label="Due" value={f.due} onChange={(due) => set({ due })} placeholder="No day" emptyLabel="No day" box={styles.due} />
          </Row>
          <View style={styles.part}>
            <T size="sm">From your log</T>
            {f.entryIds.map((id) => <Pill key={id} icon="file-text" onRemove={() => flip(id)}>{(entries.find((e) => e.id === id)?.text ?? 'An older entry').slice(0, 70)}</Pill>)}
            <Row><Picker icon="link" hint="Entries that belong to this card" label="Link entries" many value={f.entryIds} width={360} options={entries.slice(0, 100).map((e) => ({ id: e.id, label: e.text.slice(0, 120), note: dayLabel(e.daysAgo) }))} empty="No entries yet." onPick={flip} /></Row>
          </View>
          {task.column === 'done' && <Row>{featured ? <Pill icon="check">On the case study</Pill> : <Button quiet icon="star" onPress={onFeature}>Put it on the case study</Button>}</Row>}
          <RemoveAsk what="this card" onRemove={onRemove} />
        </>}>
          <Field label="What to do" value={f.title} onChangeText={(title) => set({ title })} maxLength={200} />
          <Field label="The problem it solves (optional)" value={f.problem} onChangeText={(v) => set({ problem: v })} maxLength={300} placeholder="Who is stuck without it" />
          <Field label="Notes" tall value={f.note} onChangeText={(note) => set({ note })} maxLength={1000} placeholder="Think it through here" />
          <Pictures pictures={f.pictures} canUpload={canUpload} onChange={(pictures) => set({ pictures })} />
        </Cols>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  nowrap: { flexWrap: 'nowrap' },
  between: { justifyContent: 'space-between', gap: Spacing.two },
  top: { alignItems: 'flex-start' },
  sheet: { gap: Spacing.three, padding: Spacing.three + 4 },
  part: { gap: Spacing.two, alignItems: 'stretch' },
  due: { flexGrow: 1, flexBasis: 160 },
  shots: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  shot: { flexGrow: 1, flexBasis: 200, maxWidth: 260, borderWidth: 1, borderRadius: Radius.control, overflow: 'hidden' },
  img: { width: '100%', height: 120 },
  caption: { flex: 1, minWidth: 0, paddingVertical: 7, paddingHorizontal: Spacing.two + 2, fontSize: 14.5, ...({ outlineStyle: 'none' } as object) },
});
