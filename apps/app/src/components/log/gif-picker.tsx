// Finding a GIF for an entry: in the box you write in, and on an entry already written.
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Field, T, Warn } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { live as api, type Gif } from '@/data/live';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';
import { ApiError, messageOf } from '@/lib/api';
import { config } from '@/lib/config';

// Set when the API says GIF search is not set up: the feature is then hidden until the page is reloaded.
let gifsOff = config.self;
export const gifsOn = () => !gifsOff;

/** Search for a GIF and pick one. Results come as you type, half a second after the last key
 *  (each search counts towards a small daily limit). Signed-in people only: it calls the API. */
export function GifPicker({ onPick, onOff, bare }: { onPick: (gif: Gif) => void; onOff: () => void; /** Inside a menu: no box of its own. */ bare?: boolean }) {
  const theme = useTheme();
  const [q, setQ] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [gifs, setGifs] = useState<Gif[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const text = q.trim();
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- clearing old results when the box is emptied
    if (text.length < 2) { setGifs([]); setState('idle'); setProblem(null); return; }
    let gone = false;
    setState('busy');
    const timer = setTimeout(() => {
      api.gifs(text.slice(0, 50)).then(
        (found) => { if (gone) return; setGifs(found); setProblem(null); setState('done'); track('gif_searched'); },
        (e) => {
          if (gone) return;
          // Not set up on the server: take the feature away instead of showing a search that cannot work.
          if (e instanceof ApiError && e.status === 422 && /not switched on/i.test(e.message)) { gifsOff = true; onOff(); return; }
          setProblem(messageOf(e)); setGifs([]); setState('done');
        },
      );
    }, 500);
    return () => { gone = true; clearTimeout(timer); };
  }, [text, onOff]);
  return (
    <View style={[styles.gifPanel, bare ? styles.bare : { borderColor: theme.line, backgroundColor: theme.background }]}>
      <Field label="Find a GIF for this entry" value={q} onChangeText={setQ} maxLength={50} placeholder="Like: shipped it" autoFocus accessibilityHint="Results appear below as you type" />
      {problem && <Warn>{problem}</Warn>}
      {state === 'busy' && gifs.length === 0 && <T size="xs" tone="soft" accessibilityLiveRegion="polite">Searching.</T>}
      {state === 'done' && !problem && gifs.length === 0 && <T size="xs" tone="soft">Nothing found for that. Try another word.</T>}
      {gifs.length > 0 && (
        <View style={styles.gifGrid} accessibilityRole="list">
          {gifs.map((g) => (
            <Pressable key={g.gif} onPress={() => { track('gif_picked'); onPick(g); }} accessibilityRole="button" accessibilityLabel={`Pick GIF: ${g.title || 'no title'}`} style={({ pressed }) => [styles.gifCell, { backgroundColor: theme.backgroundSelected }, pressed && styles.pressed]}>
              <Image source={{ uri: g.small }} style={styles.gifFill} contentFit="cover" alt={g.title} />
            </Pressable>
          ))}
        </View>
      )}
      <T size="xs" tone="soft">Powered by GIPHY. 20 searches a day.</T>
    </View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.7 },
  gifPanel: { borderWidth: 1, borderRadius: 14, padding: Spacing.two + 4, gap: Spacing.two },
  bare: { borderWidth: 0 },
  gifGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  gifCell: { width: 92, height: 92, borderRadius: 10, overflow: 'hidden' },
  gifFill: { width: '100%', height: '100%' },
});
