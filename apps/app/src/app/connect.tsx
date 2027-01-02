// Connect your AI: pick the assistant, follow its two or three steps, and choose what every one of them may see. The steps are in
// packages/shared/agents.json, which the site's page reads too. All of them use one MCP server at /api/mcp
// (docs/connector.md). A guest sees the whole page with the made-up person: nothing is sent, and there is no account to connect.
import agents from '@flexmywork/shared/agents.json';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Linking, StyleSheet, View } from 'react-native';

import { CopyLine, HideList, Preview, Switches } from '@/components/claude';
import { Flexa } from '@/components/flexa';
import { SkillIcon } from '@/components/skill-icon';
import { Spot } from '@/components/tour';
import { Button, Card, Label, Notice, Outside, Pill, Row, Screen, Split, T } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { useClaude } from '@/data/claude';
import { track } from '@/lib/analytics';
import { config } from '@/lib/config';

type Agent = { id: string; name: string; where: string; mark?: string; open?: { label: string; href: string }; steps: { say: string; run?: string }[]; note?: string; source: string };
const ALL = agents.agents as Agent[];

/** One assistant: where it works, the button that does most of it, and the steps in order. */
function Steps({ agent }: { agent: Agent }) {
  return (
    <>
      <Row style={styles.head} gap={Spacing.three}>
        {agent.mark ? <SkillIcon icon={agent.mark} name={agent.name} size={40} /> : <Flexa mood="joy" size={48} />}
        <View style={styles.flex}><T size="lg" bold>{agent.name}</T><T size="sm" tone="soft">{agent.where}</T></View>
        {agent.open && <Button icon="external-link" onPress={() => { track('connect_opened', { tool: agent.id }); Linking.openURL(agent.open!.href).catch(() => {}); }}>{agent.open.label}</Button>}
      </Row>
      {agent.steps.map((s, i) => (
        <View key={s.say} style={styles.step}>
          <View style={styles.number}><T size="sm" bold style={styles.numberText}>{i + 1}</T></View>
          <View style={styles.words}><T>{s.say}</T>{s.run && <CopyLine text={s.run} what={`step ${i + 1} for ${agent.name}`} />}</View>
        </View>
      ))}
      {agent.note && <T size="sm" tone="soft">{agent.note}</T>}
      <Outside href={agent.source}>{agent.id === 'other' ? 'Guide for builders' : `${agent.name}'s own guide`}</Outside>
    </>
  );
}

export default function Connect() {
  const c = useClaude(), router = useRouter(), { tool } = useLocalSearchParams<{ tool?: string }>();
  const agent = ALL.find((a) => a.id === tool) ?? ALL[0], used = c.state?.usage;
  const good = (
    <Card>
      <Label>Good to know</Label>
      {used && <T size="sm">{used.lastUsed ? `Last used ${new Date(used.lastUsed).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}. ${used.today} ${used.today === 1 ? 'request' : 'requests'} today.` : 'No assistant has used it yet.'}</T>}
      <T size="sm" tone="soft">What an assistant receives is kept by its maker under your own account there and its settings. We keep the time of the last use and the number of requests a day, not what was asked.</T>
      <T size="sm" tone="soft">To disconnect one, press Disconnect under Connections. Your log does not change. With every part switched off here, they get your profile and nothing else.</T>
      <Row><Button quiet icon="link-2" onPress={() => router.navigate('/integrations')}>Connections</Button><Outside href={`${config.site}/privacy`}>Privacy</Outside></Row>
    </Card>
  );
  return (
    <Screen title="Connect your AI" lede="Work from the assistant you already use. It reads your log, projects, jobs and resumes as they are right now, and you choose what it sees.">
      <Split sideWidth={380}
        side={c.state ? <><Switches info={c.state} save={c.save} /><HideList info={c.state} save={c.save} busy={c.busy} error={c.error} />{good}</> : good}>
        <Spot name="connect"><Card style={styles.hero}>
          <Row gap={Spacing.two}>{ALL.map((a) => <Pill key={a.id} selected={a.id === agent.id} onPress={() => router.setParams({ tool: a.id })}>{a.name}</Pill>)}</Row>
          <Steps key={agent.id} agent={agent} />
          {!c.live && <T size="sm" tone="soft">You are looking around as a guest, so there is no account to connect yet. Sign in first.</T>}
        </Card></Spot>
        <Card>
          <Label>Things to ask</Label>
          {agents.ask.map((t) => <T key={t} size="sm">&quot;{t}&quot;</T>)}
          <T size="sm" tone="soft">One question is held against everything you wrote, by meaning and not only by the same words. What you changed a minute ago is already in it.</T>
          <T size="xs" tone="soft">It writes only what you tell it, and says which dated entries an answer comes from. A resume it fits to a job is saved as a copy, each new line with the entry behind it. It can take back an entry it added in the last 24 hours, and cannot remove anything else.</T>
        </Card>
        {c.failed ? <Notice error={c.failed} onRetry={c.reload} /> : !c.state ? <Notice loading>Loading what they can see.</Notice> : <Preview info={c.state} entries={c.state.entries} />}
      </Split>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { borderColor: Brand.orange, borderWidth: 1.5, gap: Spacing.three },
  head: { alignItems: 'center' },
  step: { flexDirection: 'row', gap: Spacing.two + 4 },
  number: { width: 26, height: 26, borderRadius: 13, backgroundColor: Brand.orange, alignItems: 'center', justifyContent: 'center' },
  numberText: { color: '#14161a' },
  words: { flex: 1, minWidth: 0, gap: Spacing.two },
  flex: { flex: 1, flexBasis: 180, minWidth: 0 },
});
