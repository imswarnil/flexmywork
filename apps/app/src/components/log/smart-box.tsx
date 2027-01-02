// The box an entry is written in. It grows with the words, and shows behind the last letter how they could go on (ghost.tsx). While it is
// empty it offers a few ways to begin.
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Pill, Row, T } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { startsFor } from '@/data/finish';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';

import { GhostWords, useFinger, useGhost, useKnown, type Box } from './ghost';

/** A press on a suggestion must not take the cursor out of the box. */
const stay = { onMouseDown: (e: Event) => e.preventDefault() } as object;
type Props = { box: Box; text: string; setText: (text: string) => void; names: string[]; kind: string; placeholder: string; onSave: () => void; /** An ending for this very text (endings.tsx). */ ahead?: string | null; /** No suggestions now: somebody is speaking. */ off?: boolean };
export function SmartBox({ box, text, setText, names, kind, placeholder, onSave, ahead, off }: Props) {
  const theme = useTheme(), known = useKnown(names), finger = useFinger(), [inside, setInside] = useState(false);
  const { ghost, own, take, put, onKey, onSelectionChange } = useGhost({ box, text, setText, known, kind, ahead, off: off || !inside });
  const key = (e: { nativeEvent: object; preventDefault: () => void }) => {
    const { key: k, metaKey, ctrlKey } = e.nativeEvent as { key: string; metaKey?: boolean; ctrlKey?: boolean };
    if (k === 'Enter' && (metaKey || ctrlKey)) { e.preventDefault(); onSave(); } else onKey(e);
  };
  return (
    <View style={styles.wrap}>
      <View style={styles.box}>
        <T style={[styles.letters, styles.copy]} aria-hidden><T style={styles.unseen}>{text || ' '}</T><GhostWords ghost={ghost} hint={!finger && Platform.OS === 'web'} />{'\u200b'}</T>
        <TextInput ref={box} value={text} onChangeText={setText} multiline placeholder={placeholder} placeholderTextColor={theme.textSecondary} accessibilityLabel="New entry"
          accessibilityHint="Command or Control with Enter saves. Tab takes the words shown behind yours, Escape leaves them."
          onFocus={() => setInside(true)} onBlur={() => setInside(false)} onSelectionChange={onSelectionChange} onKeyPress={key}
          style={[styles.letters, styles.input, { color: theme.text }]} />
      </View>
      {ghost && own && finger && <Pressable {...stay} onPress={take} accessibilityRole="button" accessibilityLabel={`Add ${ghost.rest}`} style={[styles.chip, { backgroundColor: theme.backgroundSelected }]}><T size="sm" numberOfLines={1}>{`… ${ghost.rest.trim()}`}</T></Pressable>}
      {inside && !text && !off && <View {...stay}><Row gap={6} accessibilityLabel="Ways to begin">{startsFor(known, kind).map((s) => <Pill key={s} label={`Begin with: ${s}`} onPress={() => { track('start_used'); put(/\]$/.test(s) ? s : `${s} `); }}>{s.replace(/\s*\[[^\]]+\].*$/, '')} …</Pill>)}</Row></View>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, minWidth: 0, gap: Spacing.two },
  box: { minHeight: 76 },
  letters: { fontSize: 16, lineHeight: 23 },
  // the unseen copy gives the box its height, and holds the grey words where the next letter would stand
  copy: { minHeight: 76, ...({ whiteSpace: 'pre-wrap', overflowWrap: 'break-word' } as object) },
  unseen: { fontSize: 16, lineHeight: 23, ...({ color: 'transparent' } as object) },
  input: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', padding: 0, margin: 0, textAlignVertical: 'top', ...({ outlineStyle: 'none', overflow: 'hidden', resize: 'none' } as object) },
  chip: { alignSelf: 'flex-start', maxWidth: '100%', borderRadius: Radius.control, paddingVertical: 8, paddingHorizontal: 12 },
});
