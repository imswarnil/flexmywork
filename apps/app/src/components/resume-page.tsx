// The resume as a sheet of paper. It draws whatever the editor holds: the text, which sections are
// on and in what order, and the chosen look. Always on a light page, like the PDF will be.
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { T } from '@/components/ui';
import { Fonts, Spacing } from '@/constants/theme';
import { PAIRS, PERSON, THEMES, type Draft, type SectionName } from '@/data/sample';

export const LAYOUTS = ['One column', 'Two columns'] as const;
export type Design = { look: (typeof THEMES)[number]; layout: (typeof LAYOUTS)[number]; accent: string; pair: (typeof PAIRS)[number]; sources: boolean };

const lines = (text: string) => text.split('\n').map((l) => l.trim()).filter(Boolean);
const SIDE: SectionName[] = ['Skills', 'Education', 'Certificates'];

export function ResumePage({ draft, order, design, day }: { draft: Draft; order: SectionName[]; design: Design; day: (id: string) => string }) {
  const { look, layout, accent, pair, sources } = design;
  const head = pair === 'Editorial' ? Fonts?.serif : pair === 'Typewriter' ? Fonts?.mono : Fonts?.sans;
  const body = pair === 'Editorial' ? Fonts?.serif : Fonts?.sans;
  const scale = look === 'Compact' ? 0.9 : 1;
  const ink = { color: '#14161a', fontFamily: body, fontSize: 13 * scale, lineHeight: 19 * scale };
  const soft = { ...ink, color: '#5d616b' };
  const strong = { ...ink, fontWeight: 700 as const };
  const bold = look === 'Bold';
  const two = layout === 'Two columns';
  const skills = draft.skills.split(',').map((s) => s.trim()).filter(Boolean);

  const content: Record<SectionName, ReactNode> = {
    Summary: draft.summary.trim() ? <T style={ink}>{draft.summary}</T> : null,
    Experience: draft.experience.length ? draft.experience.map((job, j) => (
      <View key={j} style={styles.block}>
        <View style={styles.between}><T style={[strong, styles.flex]}>{job.title}</T><T style={soft}>{job.years}</T></View>
        {job.bullets.map((b) => (
          <View key={b.from} style={styles.bullet}>
            <T style={[ink, { color: accent }]}>•</T>
            <View style={styles.flex}><T style={ink}>{b.text}</T>{sources && <T size="xs" style={styles.source}>from your entry of {day(b.from)}</T>}</View>
          </View>
        ))}
      </View>
    )) : null,
    Projects: draft.projects.length ? draft.projects.map((p, i) => <View key={i}><T style={strong}>{p.name}</T><T style={ink}>{p.what}</T></View>) : null,
    Skills: skills.length ? (two ? skills.map((s) => <T key={s} style={ink}>{s}</T>) : <T style={ink}>{skills.join(' · ')}</T>) : null,
    Education: draft.education.trim() ? lines(draft.education).map((l) => <T key={l} style={ink}>{l}</T>) : null,
    Certificates: draft.certificates.trim() ? lines(draft.certificates).map((l) => <T key={l} style={ink}>{l}</T>) : null,
  };
  const section = (name: SectionName) => content[name] && (
    <View key={name} style={[styles.section, look === 'Classic' && styles.ruled, look === 'Compact' && styles.close]}>
      <T size="xs" bold style={{ color: look === 'Classic' ? '#14161a' : accent, fontFamily: head, letterSpacing: 1.2, textTransform: 'uppercase' }}>{name}</T>
      {content[name]}
    </View>
  );

  return (
    <View style={styles.paper}>
      <View style={[styles.header, bold && { backgroundColor: accent, padding: Spacing.four, margin: -Spacing.four, marginBottom: Spacing.one }, look === 'Modern' && { borderLeftWidth: 5, borderLeftColor: accent, paddingLeft: Spacing.three }, look === 'Classic' && styles.center]}>
        <T style={{ fontFamily: head, fontSize: 24 * scale, lineHeight: 30 * scale, fontWeight: 700, letterSpacing: -0.5, color: bold ? '#fff' : '#14161a' }}>{PERSON.name}</T>
        <T size="xs" style={{ color: bold ? 'rgba(255,255,255,0.85)' : '#5d616b', fontFamily: body }}>{PERSON.role} · city, country · email · link</T>
      </View>
      {two ? (
        <View style={styles.cols}>
          <View style={styles.narrow}>{order.filter((s) => SIDE.includes(s)).map(section)}</View>
          <View style={styles.flex}>{order.filter((s) => !SIDE.includes(s)).map(section)}</View>
        </View>
      ) : order.map(section)}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  paper: { width: '100%', maxWidth: 720, minHeight: 560, backgroundColor: '#fffdf8', borderRadius: 4, padding: Spacing.four, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 20, shadowOffset: { width: 0, height: 8 } },
  header: { gap: 4 },
  center: { alignItems: 'center' },
  section: { marginTop: Spacing.three, gap: Spacing.two },
  ruled: { borderTopWidth: 1, borderTopColor: '#dedad0', paddingTop: Spacing.three },
  close: { marginTop: Spacing.two, gap: Spacing.one },
  block: { gap: 5 },
  between: { flexDirection: 'row', gap: Spacing.two, alignItems: 'baseline' },
  bullet: { flexDirection: 'row', gap: Spacing.two },
  source: { color: '#b5461c', marginTop: 1 },
  cols: { flexDirection: 'row', gap: Spacing.three },
  narrow: { width: 124 },
});
