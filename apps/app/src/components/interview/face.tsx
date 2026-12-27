// Who asks the questions, on phones: a plain drawing of Flexa from boxes, because the phone apps cannot draw his SVG yet.
// The web has the real one (face.web.tsx). Same sheet, same folded corner, same colours; he blinks and nothing else moves,
// and he keeps still for people who ask for less motion.
import { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

export type FaceProps = { mood: 'talk' | 'listen' | 'happy' | 'idle'; size?: number };
const INK = '#14161a', PAPER = '#fffdf8', FOLD = '#ff5a1f', RULE = '#d9d3c4';

export function Face({ mood, size = 132 }: FaceProps) {
  const [shut, setShut] = useState(false);
  useEffect(() => {
    let every: ReturnType<typeof setInterval> | undefined, open: ReturnType<typeof setTimeout> | undefined, gone = false;
    AccessibilityInfo.isReduceMotionEnabled().then((less) => {
      if (less || gone) return;
      every = setInterval(() => { setShut(true); open = setTimeout(() => setShut(false), 140); }, 5000);
    }, () => {});
    return () => { gone = true; clearInterval(every); clearTimeout(open); };
  }, []);
  const u = size / 100, eye = [styles.eye, { width: 11 * u, height: (shut ? 2 : 11) * u, borderRadius: 6 * u }];
  return (
    <View style={{ width: size, height: size }} aria-hidden>
      <View style={[styles.sheet, { left: 14 * u, top: 8 * u, width: 72 * u, height: 84 * u, borderRadius: 10 * u, borderWidth: 3 * u }]}>
        <View style={[styles.fold, { width: 18 * u, height: 18 * u, borderBottomLeftRadius: 8 * u, borderWidth: 3 * u, top: -3 * u, right: -3 * u }]} />
        <View style={[styles.eyes, { marginTop: 28 * u, gap: 20 * u, height: 11 * u }]}><View style={eye} /><View style={eye} /></View>
        <View style={[styles.mouth, { marginTop: 8 * u, width: 14 * u, height: (mood === 'talk' ? 8 : 3) * u, borderRadius: 5 * u }]} />
        <View style={[styles.rule, { bottom: 16 * u, left: 8 * u, right: 22 * u, height: 3 * u }]} />
        <View style={[styles.rule, { bottom: 8 * u, left: 8 * u, right: 10 * u, height: 3 * u }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { position: 'absolute', backgroundColor: PAPER, borderColor: INK, alignItems: 'center' },
  fold: { position: 'absolute', backgroundColor: FOLD, borderColor: INK },
  eyes: { flexDirection: 'row', alignItems: 'center' },
  eye: { backgroundColor: INK },
  mouth: { backgroundColor: INK },
  rule: { position: 'absolute', backgroundColor: RULE, borderRadius: 2 },
});
