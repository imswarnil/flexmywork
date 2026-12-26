// The dark half of the sign-in page: what the product does, drawn with type and shapes only. Three lines of
// a made-up log turn into one line of a resume. Always dark, whatever the page's own colours are.
import { StyleSheet, View } from 'react-native';

import { Brand, Fonts } from '@/constants/theme';

import { Icon } from '../icon';
import { T } from '../ui';

const LOG: [day: string, text: string, color: string][] = [
  ['Mon', 'Moved the first two services to the new database.', Brand.orange],
  ['Wed', 'Wrote the runbook and walked the team through it.', Brand.teal],
  ['Fri', 'Switched the last one over. No downtime.', Brand.sun],
];
const PROMISES = ['Private to you', 'Never made up', 'Export or delete any time'];

export function Showcase() {
  return (
    <View style={styles.half} aria-hidden>
      <View style={styles.inner}>
        <T style={styles.title}>Your work, remembered.</T>
        <T style={styles.lede}>Write one line a day. When you need a resume, an appraisal or an answer, it is already there.</T>
        <View style={styles.scene}>
          <View style={styles.card}>
            <T size="xs" style={styles.dim}>Your log, this week</T>
            {LOG.map(([day, text, color]) => (
              <View key={day} style={styles.line}>
                <View style={[styles.dot, { backgroundColor: color }]} />
                <T size="xs" mono style={styles.day}>{day}</T>
                <T size="sm" style={styles.words}>{text}</T>
              </View>
            ))}
          </View>
          <View style={styles.stem} />
          <View style={[styles.card, styles.paper]}>
            <T size="xs" style={styles.paperDim}>On your resume</T>
            <T size="sm" bold style={styles.ink}>Moved services to a new database with no downtime, wrote the runbook and walked the team through it.</T>
            <View style={styles.from}><Icon name="link" size={12} color="#5a5d66" /><T size="xs" style={styles.paperDim}>from 3 entries in your log</T></View>
          </View>
        </View>
        <View style={styles.promises}>{PROMISES.map((p) => <View key={p} style={styles.promise}><Icon name="check" size={14} color={Brand.orange} /><T size="sm" style={styles.soft}>{p}</T></View>)}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  half: { flex: 1, backgroundColor: '#131418', alignItems: 'center', justifyContent: 'center', padding: 48 },
  inner: { width: '100%', maxWidth: 480, gap: 16 },
  title: { color: '#ffffff', fontFamily: Fonts?.display, fontSize: 44, lineHeight: 48, fontWeight: 700, letterSpacing: -1.2 },
  lede: { color: '#b9bcc5', fontSize: 17, lineHeight: 26 },
  scene: { marginTop: 20 },
  card: { borderRadius: 14, borderWidth: 1, borderColor: '#2b2d34', backgroundColor: '#1c1e23', padding: 18, gap: 12 },
  dim: { color: '#9a9da7' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  day: { width: 30, color: '#9a9da7' },
  words: { flex: 1, color: '#eceae5' },
  stem: { width: 2, height: 24, marginLeft: 40, backgroundColor: Brand.orange },
  paper: { backgroundColor: '#ffffff', borderColor: '#ffffff', gap: 8 },
  paperDim: { color: '#5a5d66' },
  ink: { color: '#16181d' },
  from: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  promises: { flexDirection: 'row', flexWrap: 'wrap', gap: 18, marginTop: 16 },
  promise: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  soft: { color: '#d3d4d8' },
});
