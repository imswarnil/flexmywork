// Where you work and have worked: each company with its industry and its projects. An entry in the
// log belongs to one project, so this is what the log is filed under.
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, Check, Label, Pill, Row, Screen, Split, T, Toggle , soonInLive } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { INDUSTRIES, WORK } from '@/data/sample';
import { useStore } from '@/data/store';

function Companies() {
  const { entries } = useStore();
  const router = useRouter();
  const [hidden, setHidden] = useState<Record<string, boolean>>(Object.fromEntries(WORK.map((w) => [w.name, w.confidential])));
  return (
    <Screen title="Companies" lede="Set up where you work once. Every entry is then filed under a company and one of its projects." action={<Button>Add a company</Button>}>
      <Split
        side={<>
          <Card>
            <Label>Keeping work confidential</Label>
            <Check done>Private entries are never read by AI and never put on a resume</Check>
            <Check done>A confidential company is written as a description, not by name</Check>
            <Check done>You are warned before saving something that looks like a secret</Check>
            <Check done>Your log is stored encrypted, in a space only you can open</Check>
            <T size="xs" tone="soft">Write what you did and what changed. Leave out customer names, figures under agreement and anything from a private system.</T>
          </Card>
          <Card><Label>Industries</Label><Row>{INDUSTRIES.map((i) => <Pill key={i}>{i}</Pill>)}</Row><T size="xs" tone="soft">The industry helps match your log to jobs in the same field.</T></Card>
        </>}>
        {WORK.map((w) => {
          const count = (p: string) => entries.filter((e) => e.project === p).length;
          return (
            <Card key={w.name}>
              <Row style={styles.between}>
                <Row gap={Spacing.three}>
                  <View style={styles.logo}><T size="lg" bold style={styles.white}>{w.name[0]}</T></View>
                  <View><T size="lg" bold>{w.name}</T><T size="sm" tone="soft">{[w.role, w.years].filter(Boolean).join(' · ') || 'Not a job'}</T></View>
                </Row>
                <Row><Pill dot={Brand.teal}>{w.industry}</Pill><Button quiet>Edit</Button></Row>
              </Row>
              <Label>Projects</Label>
              <View style={styles.projects}>
                {w.projects.map((p) => (
                  <Pressable key={p} onPress={() => router.navigate({ pathname: '/projects', params: { project: p } })} accessibilityRole="link" style={styles.project}><T bold>{p}</T><T size="xs" tone="soft">{count(p)} {count(p) === 1 ? 'entry' : 'entries'} · open →</T></Pressable>
                ))}
                <Pressable onPress={() => router.navigate('/projects')} accessibilityRole="link" style={[styles.project, styles.add]}><T size="sm" tone="soft">+ Add a project</T></Pressable>
              </View>
              {w.role !== '' && <>
                <Toggle on={hidden[w.name]} onChange={(on) => setHidden({ ...hidden, [w.name]: on })}>🔒 Confidential: never name this company outside my log</Toggle>
                {hidden[w.name] && <T size="xs" tone="soft">On resumes and in answers it is written as "{w.alias}", and its projects by what they were, not what they were called.</T>}
              </>}
            </Card>
          );
        })}
      </Split>
    </Screen>
  );
}

const styles = StyleSheet.create({
  between: { justifyContent: 'space-between', gap: Spacing.three },
  white: { color: '#fff' },
  logo: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#14161a', alignItems: 'center', justifyContent: 'center' },
  projects: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  project: { borderWidth: 1, borderColor: '#dedad0', borderRadius: 12, paddingVertical: Spacing.two, paddingHorizontal: Spacing.three, gap: 2, minWidth: 150 },
  add: { borderStyle: 'dashed', justifyContent: 'center' },
});

// No backend for this page yet: a signed-in person sees "Coming soon", never the sample person.
export default soonInLive(Companies, 'Companies');
