import { StyleSheet, View } from 'react-native';

import { Button, Card, Check, Divider, Label, Pill, Row, Screen, Split, T } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { IDEAS, PERSON } from '@/data/sample';

export default function You() {
  return (
    <Screen title="You" lede="Your account, what we email you, and what gets built next.">
      <Split
        side={<>
          <Card>
            <Label>Plan</Label>
            <T size="lg" bold>Free</T>
            <T size="sm" tone="soft">The log is free. The paid plan adds AI résumés and the learning plan.</T>
            <Button>See the paid plan</Button>
          </Card>
          <Card>
            <Label>Your data</Label>
            <T size="sm" tone="soft">It is yours. Take it with you or remove it at any time.</T>
            <Row><Button quiet>Export everything</Button><Button quiet>Delete account</Button></Row>
          </Card>
        </>}>
        <Card>
          <Row gap={Spacing.three}>
            <View style={styles.avatar}><T size="lg" bold style={{ color: '#fff' }}>{PERSON.initials}</T></View>
            <View style={{ flex: 1, gap: 2 }}><T size="lg" bold>{PERSON.name}</T><T size="sm" tone="soft">{PERSON.role} at {PERSON.company}</T></View>
            <Button quiet>Edit profile</Button>
          </Row>
          <Divider />
          <Row style={{ justifyContent: 'space-between' }}><T size="sm" tone="soft">Email</T><T size="sm">not signed in</T></Row>
          <Row style={{ justifyContent: 'space-between' }}><T size="sm" tone="soft">Goal</T><T size="sm">{PERSON.goal}</T></Row>
          <Row style={{ justifyContent: 'space-between' }}><T size="sm" tone="soft">Daily reminder</T><T size="sm">6:00 pm, weekdays</T></Row>
        </Card>
        <Card>
          <Label>Emails you get</Label>
          <Check done>Product updates: what changed and what is next</Check>
          <Check done>Launch and early access</Check>
          <Check done={false}>Tips and stories on keeping a work log</Check>
        </Card>
        <Card>
          <Label>Log from where you work</Label>
          {[['GitHub', 'turn merged pull requests into entries'], ['Calendar', 'suggest entries from meetings you led'], ['Claude', 'log and ask from a chat']].map(([name, what]) => (
            <Row key={name} style={{ justifyContent: 'space-between' }}><View style={{ flex: 1 }}><T size="sm" bold>{name}</T><T size="xs" tone="soft">{what}</T></View><Pill>Planned</Pill></Row>
          ))}
        </Card>
        <Card>
          <Label>Vote on what gets built</Label>
          {IDEAS.map(([idea, votes, mine]) => (
            <Row key={idea} style={{ justifyContent: 'space-between' }}><T size="sm" style={{ flex: 1 }}>{idea}</T><Pill dot={mine ? Brand.orange : undefined} selected={mine}>▲ {votes}</Pill></Row>
          ))}
        </Card>
      </Split>
    </Screen>
  );
}

const styles = StyleSheet.create({
  avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: Brand.teal, alignItems: 'center', justifyContent: 'center' },
});
