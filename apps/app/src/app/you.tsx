import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button, Card, Check, Divider, Label, Pill, Progress, Row, Screen, Segmented, Split, T, useView } from '@/components/ui';
import { Brand, Fonts, Spacing } from '@/constants/theme';
import { BASE_RESUME, IDEAS, PERSON, PROFILE, USAGE } from '@/data/sample';
import { useTheme } from '@/hooks/use-theme';

const TABS = ['Profile', 'Your resume', 'Account'] as const;

export default function You() {
  const theme = useTheme();
  const [tab, setTab] = useView(TABS);
  const [text, setText] = useState(BASE_RESUME);
  return (
    <Screen title="You" lede="Who you are, the resume you already have, and your account." action={<Segmented options={TABS} value={tab} onChange={setTab} />}>
      {tab === 'Profile' && (
        <Split
          side={<>
            <Card><Label>Goal</Label><T size="lg" bold>{PERSON.goal}</T><T size="sm" tone="soft">Used to pick what to learn and which jobs fit.</T><Button quiet>Change goal</Button></Card>
            <Card><Label>Set up</Label><Check done>Add your profile</Check><Check done>Paste the resume you have</Check><Check done>Write your first entry</Check><Check done={false}>Pick target companies</Check><Check done={false}>Add your documents</Check></Card>
          </>}>
          <Card>
            <Row gap={Spacing.three}>
              <View style={styles.avatar}><T size="lg" bold style={styles.white}>{PERSON.initials}</T></View>
              <View style={styles.flex}><T size="lg" bold>{PERSON.name}</T><T size="sm" tone="soft">{PROFILE.headline}</T><T size="xs" tone="soft">{PROFILE.place}</T></View>
              <Button quiet>Edit profile</Button>
            </Row>
            <Row>{PROFILE.links.map((l) => <Pill key={l}>↗ {l}</Pill>)}</Row>
          </Card>
          <Card>
            <Row style={styles.between}><Label>Where you have worked</Label><Button quiet>Add</Button></Row>
            {PROFILE.work.map(([role, where, when], i) => <View key={role}>{i > 0 && <Divider />}<Row style={[styles.between, i > 0 && styles.gapTop]}><View><T bold>{role}</T><T size="sm" tone="soft">{where}</T></View><T size="sm" tone="soft">{when}</T></Row></View>)}
          </Card>
          <Card>
            <Row style={styles.between}><Label>Skills</Label><T size="xs" tone="soft">orange dot: also shown in your log</T></Row>
            <Row>{PROFILE.skills.map((s, i) => <Pill key={s} dot={i < 5 ? Brand.orange : undefined}>{s}</Pill>)}</Row>
          </Card>
        </Split>
      )}

      {tab === 'Your resume' && (
        <Split
          side={<>
            <Card>
              <Label>Why plain text</Label>
              <T size="sm" tone="soft">This is your starting point: the facts that are older than your log, like past jobs and education. Keep it as simple text. Looks and layout are chosen later, in Resumes.</T>
            </Card>
            <Card>
              <Label>What happens to it</Label>
              <Check done>Saved as your "General resume"</Check>
              <Check done>Read together with your log when a resume is tailored</Check>
              <Check done={false}>Never changed without you seeing it</Check>
            </Card>
          </>}>
          <Card>
            <Row style={styles.between}><Label>The resume you have</Label><Row><Button quiet>Import a file</Button><Button>Save</Button></Row></Row>
            <TextInput multiline value={text} onChangeText={setText} accessibilityLabel="Your resume as text"
              style={[styles.text, { borderColor: theme.line, backgroundColor: theme.background, color: theme.text, fontFamily: Fonts?.mono }]} />
            <T size="xs" tone="soft">{text.trim().split(/\s+/).length} words · PDF and Word files are turned into text when you import them.</T>
          </Card>
        </Split>
      )}

      {tab === 'Account' && (
        <Split
          side={<>
            <Card><Label>Plan</Label><T size="lg" bold>Free</T><T size="sm" tone="soft">The log is free. The paid plan adds AI resumes and the learning plan.</T><Button>See the paid plan</Button></Card>
            <Card><Label>Your data</Label><T size="sm" tone="soft">Kept in your own locked space, encrypted. Take it with you or remove it at any time.</T><Row><Button quiet>Export everything</Button><Button quiet>Delete account</Button></Row></Card>
          </>}>
          <Card>
            <Label>Sign-in</Label>
            <Row style={styles.between}><T size="sm" tone="soft">Email</T><T size="sm">not signed in</T></Row>
            <Row style={styles.between}><T size="sm" tone="soft">Daily reminder</T><T size="sm">6:00 pm, weekdays</T></Row>
          </Card>
          <Card>
            <Label>Your use, free plan</Label>
            {USAGE.map(([what, used, of, note]) => (
              <View key={what} style={styles.use}>
                <Row style={styles.between}><T size="sm">{what}</T><T size="sm" bold>{used} of {of}{note === 'MB' ? ' MB' : ''}</T></Row>
                <Progress value={used / of} color={used >= of ? Brand.orange : Brand.teal} />
                {note !== '' && note !== 'MB' && <T size="xs" tone="soft">{note}</T>}
              </View>
            ))}
            <T size="xs" tone="soft">Limits keep the service fast and fair for everyone. The paid plan raises them.</T>
          </Card>
          <Card><Label>Emails you get</Label><Check done>Product updates: what changed and what is next</Check><Check done>Launch and early access</Check><Check done={false}>Tips and stories on keeping a work log</Check></Card>
          <Card>
            <Label>Connect</Label>
            {[['Claude', 'log your work and ask your log from a chat'], ['Command line', 'add an entry from your terminal'], ['GitHub', 'turn merged pull requests into entries'], ['Calendar', 'suggest entries from meetings you led']].map(([name, what]) => (
              <Row key={name} style={styles.between}><View style={styles.flex}><T size="sm" bold>{name}</T><T size="xs" tone="soft">{what}</T></View><Pill>Planned</Pill></Row>
            ))}
          </Card>
          <Card><Label>Vote on what gets built</Label>{IDEAS.map(([idea, votes, mine]) => <Row key={idea} style={styles.between}><T size="sm" style={styles.flex}>{idea}</T><Pill dot={mine ? Brand.orange : undefined} selected={mine}>▲ {votes}</Pill></Row>)}</Card>
        </Split>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  between: { justifyContent: 'space-between', gap: Spacing.three },
  gapTop: { paddingTop: Spacing.two },
  use: { gap: 5 },
  white: { color: '#fff' },
  avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: Brand.teal, alignItems: 'center', justifyContent: 'center' },
  text: { minHeight: 420, borderWidth: 1, borderRadius: 12, padding: Spacing.three, fontSize: 13.5, lineHeight: 21, textAlignVertical: 'top', ...({ outlineStyle: 'none' } as object) },
});
