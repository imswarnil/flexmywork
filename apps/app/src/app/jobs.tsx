import { ScrollView, StyleSheet, View } from 'react-native';

import { Button, Card, Check, Label, Pill, Row, Screen, Stat, T } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { JOBS, PREP } from '@/data/sample';
import { useTheme } from '@/hooks/use-theme';

export default function Jobs() {
  const theme = useTheme();
  const all = Object.values(JOBS).flat();
  return (
    <Screen title="Jobs" lede="Every job you are going for, from saved to offer, with the résumé made for it." action={<Button>Add a job</Button>}>
      <Row gap={Spacing.three}>
        <Stat label="In play" value={`${all.length}`} />
        <Stat label="Interviews" value={`${JOBS.Interview.length}`} note="next: Thursday" />
        <Stat label="Best match" value={`${Math.max(...all.map((j) => j.match))}%`} />
      </Row>
      <ScrollView horizontal contentContainerStyle={styles.board}>
        {Object.entries(JOBS).map(([stage, jobs]) => (
          <View key={stage} style={[styles.lane, { borderColor: theme.line }]}>
            <Row style={{ justifyContent: 'space-between' }}><Label>{stage}</Label><T size="xs" tone="soft">{jobs.length}</T></Row>
            {jobs.length === 0 && <T size="sm" tone="soft">Nothing here yet.</T>}
            {jobs.map((j) => (
              <Card key={j.title}>
                <T bold>{j.title}</T>
                <T size="sm" tone="soft">{j.company}</T>
                <Row><Pill dot={j.match >= 75 ? Brand.teal : Brand.sun}>{j.match}% match</Pill></Row>
                <T size="xs" tone="soft">{j.note}</T>
              </Card>
            ))}
          </View>
        ))}
      </ScrollView>
      <Card>
        <Label>Prepare for Thursday</Label>
        <T bold>Senior Backend Engineer · Sample Payments Co</T>
        <T size="sm" tone="soft">Likely questions, each with entries from your log that answer it.</T>
        {PREP.map((q, i) => <Check key={q} done={i === 0}>{q}</Check>)}
        <Row><Button>Practise answers</Button><Button quiet>Download documents</Button></Row>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  board: { gap: Spacing.three, paddingBottom: Spacing.one },
  lane: { width: 272, gap: Spacing.two + 2, borderWidth: 1, borderStyle: 'dashed', borderRadius: 18, padding: Spacing.two + 4, alignSelf: 'flex-start', minHeight: 140 },
});
