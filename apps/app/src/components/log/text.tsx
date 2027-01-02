// An entry's words, changed where they stand. Press them and type: an unseen copy of the text gives the
// box its size, so the page does not jump. Cmd or Ctrl with Enter saves, and so does leaving the box;
// Escape puts it back.
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { data } from '@/components/editable';
import { useSkillOptions } from '@/components/projects/fields';
import { T, Warn } from '@/components/ui';
import { Fonts } from '@/constants/theme';
import { looksSensitive, type Entry } from '@/data/sample';
import { endingsFor } from '@/data/finish';
import { useWorkData } from '@/data/next';
import { useTheme } from '@/hooks/use-theme';

import { GhostWords, useFinger, useGhost, useKnown } from './ghost';
import type { Edit } from './use-edit';
import { retype } from './words';

function Box({ entry, first, edit, onClose }: { entry: Entry; first: string; edit: Edit; onClose: (said?: string) => void }) {
  const theme = useTheme();
  const [text, setText] = useState(first);
  const over = useRef(false);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const skills = useSkillOptions(), { companies, projects } = useWorkData(), finger = useFinger(), known = useKnown([...skills.map((s) => s.label), ...[...projects, ...companies].map((x) => x.name)]);
  const { ghost, onKey, onSelectionChange } = useGhost({ box: input, text, setText, known, kind: entry.kind, ahead: endingsFor(text, entry.kind)[0], off: finger || text === first });
  useEffect(() => {
    input.current?.focus();
    const el = input.current as unknown as HTMLTextAreaElement | null;
    el?.setSelectionRange?.(el.value.length, el.value.length);
  }, []);
  const save = () => {
    if (over.current) return;
    over.current = true;
    const next = retype(entry.text, text, entry.tags);
    if (!next.text) return onClose('An entry needs some words, so we kept what was there.');
    const words = next.text !== entry.text, tags = next.tags.length !== entry.tags.length;
    if (words || tags) edit.save({ ...(words && { text: next.text }), ...(tags && { tags: next.tags }) }); else edit.forget();
    onClose();
  };
  const cancel = () => { over.current = true; edit.forget(); onClose(); };
  return (
    <>
      <View {...data({ words: 'open' })} style={styles.box}>
        <T style={styles.unseen} aria-hidden>{text}<GhostWords ghost={ghost} />{'\u200b'}</T>
        <TextInput ref={input} value={text} onChangeText={setText} onBlur={save} onSelectionChange={onSelectionChange} multiline maxLength={2000} accessibilityLabel="Change this entry" accessibilityHint="Command or Control with Enter saves, Escape cancels"
          onKeyPress={(e) => {
            const { key, metaKey, ctrlKey } = e.nativeEvent as { key: string; metaKey?: boolean; ctrlKey?: boolean };
            if (key === 'Enter' && (metaKey || ctrlKey)) { e.preventDefault(); save(); } else if (onKey(e)) return; else if (key === 'Escape') { e.preventDefault(); cancel(); }
          }}
          style={[styles.input, { color: theme.text }]} />
      </View>
      {!entry.sensitive && looksSensitive(text) && !looksSensitive(entry.text) && <Warn>This looks like it may hold something sensitive (a secret, a customer or a number). Take it out, or mark the entry personal.</Warn>}
    </>
  );
}

export function EntryText({ entry, edit, open, onOpen }: { entry: Entry; edit: Edit; open: boolean; onOpen: (open: boolean) => void }) {
  const [said, setSaid] = useState<string | null>(null);
  // What could not be saved is still here: the box opens with it.
  const lost = edit.note?.state === 'failed' ? edit.note.change.text : undefined;
  if (open) return <Box entry={entry} first={lost ?? entry.text} edit={edit} onClose={(line) => { setSaid(line ?? null); onOpen(false); }} />;
  const start = () => {
    // Marking some words to copy them is not a wish to change them.
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.getSelection()?.toString()) return;
    setSaid(null); onOpen(true);
  };
  return (
    <>
      <Pressable onPress={start} accessibilityRole="button" accessibilityLabel={`${entry.text}. Press to change it.`} {...data({ words: 'shut' })} style={styles.box}><T>{entry.text}</T></Pressable>
      {said && <T size="sm" tone="soft" accessibilityLiveRegion="polite">{said}</T>}
    </>
  );
}

const styles = StyleSheet.create({
  box: { ...({ userSelect: 'text' } as object) },
  unseen: { ...({ color: 'transparent' } as object) },
  // Exactly where the unseen copy stands: the same letters, inside the same 3 and 7 of padding.
  input: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', paddingVertical: Platform.OS === 'web' ? 3 : 0, paddingHorizontal: Platform.OS === 'web' ? 7 : 0, margin: 0, fontSize: 16, lineHeight: 24, fontFamily: Fonts?.sans, borderWidth: 0, backgroundColor: 'transparent', overflow: 'hidden', ...({ outlineStyle: 'none', resize: 'none' } as object) },
});
