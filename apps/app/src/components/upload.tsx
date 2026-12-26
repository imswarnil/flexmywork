// Sending files: one hook that checks each picked file, sends it and keeps track of how far it is,
// and the rows that show it (name, a bar, and what went wrong with a way to try again).
import { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { fileProblem, sizeText, useNext, type FileKind, type FileRow } from '@/data/next';
import { lineOf } from '@/data/use-load';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';

import { SeePro } from './billing/see-pro';
import { Icon } from './icon';
import { Progress, T } from './ui';

export type Sending = { key: string; name: string; size: number; part: number; error?: string };

/** `onDone` gets each file as it becomes ready, with the bytes that were sent (to show it at once). */
export function useUploads(kind: FileKind, onDone: (row: FileRow, sent: Blob) => void | Promise<void>, perKind?: Partial<Record<FileKind, number>>) {
  const next = useNext();
  const [items, setItems] = useState<Sending[]>([]);
  const kept = useRef(new Map<string, { blob: Blob; name: string }>());
  const count = useRef(0);
  const change = (key: string, patch: Partial<Sending>) => setItems((all) => all.map((i) => (i.key === key ? { ...i, ...patch } : i)));
  const drop = useCallback((key: string) => { kept.current.delete(key); setItems((all) => all.filter((i) => i.key !== key)); }, []);
  const one = async (key: string) => {
    const file = kept.current.get(key);
    if (!file) return;
    const problem = fileProblem(kind, { type: file.blob.type, name: file.name, size: file.blob.size }, perKind);
    if (problem) { change(key, { error: problem }); return; }
    change(key, { error: undefined, part: 0 });
    try {
      const row = await next.upload(kind, file.blob, file.name, (part) => change(key, { part }));
      await onDone(row, file.blob);
      drop(key);
    } catch (e) { change(key, { error: lineOf(e) }); track('file_upload_failed', { kind }); }
  };
  /** One after another, so a slow line is not split between them. */
  const send = async (files: (Blob & { name?: string })[], nameOf?: (i: number) => string) => {
    const keys = files.map((blob, i) => { const key = `u${++count.current}`; kept.current.set(key, { blob, name: nameOf?.(i) ?? blob.name ?? 'file' }); return key; });
    setItems((all) => [...all, ...keys.map((key) => { const f = kept.current.get(key)!; return { key, name: f.name, size: f.blob.size, part: 0 }; })]);
    for (const key of keys) await one(key);
  };
  return { items, send, retry: one, dismiss: drop, busy: items.some((i) => !i.error) };
}

export function UploadRows({ items, onRetry, onDismiss }: { items: Sending[]; onRetry: (key: string) => void; onDismiss: (key: string) => void }) {
  const theme = useTheme();
  if (items.length === 0) return null;
  return (
    <View style={styles.list} accessibilityLiveRegion="polite">
      {items.map((i) => (
        <View key={i.key} style={[styles.row, { borderColor: i.error ? theme.danger : theme.line, backgroundColor: theme.background }]}>
          <Icon name={i.error ? 'alert-triangle' : 'upload-cloud'} size={15} color={i.error ? theme.danger : theme.textSecondary} />
          <View style={styles.flex}>
            <T size="sm" numberOfLines={1}>{i.name}</T>
            {i.error
              ? <><T size="xs" style={{ color: theme.danger }} accessibilityRole="alert">{i.error}</T><SeePro when={i.error} /></>
              : <><Progress value={i.part} /><T size="xs" tone="soft">{i.part >= 1 ? 'Checking.' : `Sending, ${Math.round(i.part * 100)}% of ${sizeText(i.size)}`}</T></>}
          </View>
          {i.error && <Pressable onPress={() => onRetry(i.key)} accessibilityRole="button" accessibilityLabel={`Try ${i.name} again`} hitSlop={8}><Icon name="refresh-cw" size={15} /></Pressable>}
          {i.error && <Pressable onPress={() => onDismiss(i.key)} accessibilityRole="button" accessibilityLabel={`Dismiss ${i.name}`} hitSlop={8}><Icon name="x" size={15} tone="soft" /></Pressable>}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0, gap: 4 },
  list: { gap: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 2, borderWidth: 1, borderRadius: 12, padding: Spacing.two + 2 },
});

/** Opens a file in a new tab. The tab is opened at once (a browser blocks one opened later), then
 *  sent to the file's five-minute address. Answers a plain line when it did not work. */
export async function openFile(fileUrl: (id: string) => Promise<{ url: string }>, id: string): Promise<string | null> {
  const tab = typeof window !== 'undefined' && typeof window.open === 'function' ? window.open('', '_blank') : null;
  try {
    const { url } = await fileUrl(id);
    if (tab) tab.location.href = url; else if (typeof location !== 'undefined') location.assign(url);
    track('file_opened');
    return null;
  } catch (e) { tab?.close(); return lineOf(e); }
}
