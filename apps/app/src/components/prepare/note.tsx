// A box for the person's own words, saved when they press Save.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Field, Row, T, Warn } from '@/components/ui';
import { Spacing } from '@/constants/theme';

/** Answers null when it was saved, else a plain line. */
export type SaveNote = (themeId: string, text: string) => Promise<string | null>;

export function Note({ label, start, placeholder, onSave }: { label: string; start: string; placeholder: string; onSave: (text: string) => Promise<string | null> }) {
  const [text, setText] = useState(start), [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle'), [problem, setProblem] = useState<string | null>(null);
  const changed = text.trim() !== start.trim();
  const save = async () => { setState('saving'); setProblem(null); const said = await onSave(text.trim()); setProblem(said); setState(said ? 'idle' : 'saved'); };
  return (
    <View style={styles.note}>
      <Field label={label} tall value={text} maxLength={2000} placeholder={placeholder} onChangeText={(t) => { setText(t); setState('idle'); }} />
      {problem && <Warn>{problem}</Warn>}
      {changed ? <Row><Button quiet icon="check" disabled={state === 'saving'} onPress={save}>{state === 'saving' ? 'Saving' : 'Save'}</Button></Row> : state === 'saved' && <T size="sm" tone="soft">Saved.</T>}
    </View>
  );
}
const styles = StyleSheet.create({ note: { gap: Spacing.two } });
