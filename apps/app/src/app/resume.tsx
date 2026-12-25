import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, Check, Label, Pill, Progress, Row, Screen, Split, T } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { PERSON, RESUMES, RESUME_BODY, shortDay } from '@/data/sample';
import { useStore } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';

export default function Resume() {
  const theme = useTheme();
  const { entries } = useStore();
  const [open, setOpen] = useState(RESUMES[0].id);
  const r = RESUMES.find((x) => x.id === open)!;
  const day = (id: string) => { const e = entries.find((x) => x.id === id); return e ? shortDay(e.daysAgo) : ''; };
  return (
    <Screen title="Résumés" lede="One résumé per job, written only from your log. Nothing is invented." action={<Button>Match a job</Button>}>
      <Split sideWidth={360}
        side={<>
          <Card>
            <Label>What the job asks for</Label>
            <Row style={{ justifyContent: 'space-between' }}><T size="xl" bold>{r.match}%</T><T size="sm" tone="soft">found in your log</T></Row>
            <Progress value={r.match / 100} color={Brand.orange} />
            {RESUME_BODY.asked.map(([what, has]) => <Check key={what} done={has}>{what}{has ? '' : '  ·  not in your log yet'}</Check>)}
            <T size="xs" tone="soft">Missing skills are left off the résumé and added to your learning plan.</T>
          </Card>
          <Card>
            <Label>Your résumés</Label>
            {RESUMES.map((x) => (
              <Pressable key={x.id} onPress={() => setOpen(x.id)} accessibilityRole="button" style={[styles.item, { borderColor: x.id === open ? theme.text : theme.line }]}>
                <View style={styles.flex}><T size="sm" bold>{x.job}</T><T size="xs" tone="soft">{x.company} · {shortDay(x.made)}</T></View>
                <Pill dot={x.state === 'Sent' ? Brand.teal : Brand.sun}>{x.state}</Pill>
              </Pressable>
            ))}
          </Card>
        </>}>
        <Row style={{ justifyContent: 'space-between' }}>
          <View><T bold>{r.job}</T><T size="sm" tone="soft">{r.company} · built from {r.used} entries</T></View>
          <Row><Button quiet>Edit</Button><Button quiet>Download PDF</Button></Row>
        </Row>
        <View style={[styles.paper, { borderColor: theme.line }]}>
          <T size="xl" bold style={styles.ink}>{PERSON.name}</T>
          <T size="sm" style={styles.inkSoft}>{PERSON.role} · city, country · email · link</T>
          <T style={[styles.ink, styles.summary]}>{RESUME_BODY.summary}</T>
          {RESUME_BODY.sections.map((s) => (
            <View key={s.title} style={styles.section}>
              <T size="xs" mono bold style={styles.ink}>{s.title}</T>
              {s.lines.map((l) => (
                <View key={l.from} style={styles.bullet}>
                  <T style={styles.ink}>•</T>
                  <View style={styles.flex}><T style={styles.ink}>{l.text}</T><T size="xs" style={styles.source}>from your entry of {day(l.from)}</T></View>
                </View>
              ))}
            </View>
          ))}
          <View style={styles.section}>
            <T size="xs" mono bold style={styles.ink}>Skills</T>
            <T style={styles.ink}>{RESUME_BODY.skills.join(' · ')}</T>
          </View>
        </View>
      </Split>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  item: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderWidth: 1, borderRadius: 12, padding: Spacing.two + 2 },
  paper: { backgroundColor: '#fffdf8', borderWidth: 1, borderRadius: 6, padding: Spacing.five, gap: Spacing.two, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } },
  ink: { color: '#14161a' },
  inkSoft: { color: '#5d616b' },
  summary: { marginTop: Spacing.two },
  section: { marginTop: Spacing.three, gap: Spacing.two, borderTopWidth: 1, borderTopColor: '#dedad0', paddingTop: Spacing.three },
  bullet: { flexDirection: 'row', gap: Spacing.two },
  source: { color: '#b5461c', marginTop: 2 },
});
