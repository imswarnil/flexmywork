// Connect Claude: one address to paste, or one button that opens Claude with it filled in, and what
// Claude may see. The connector is an MCP server at /api/mcp (docs/connector.md). A guest sees the whole page with the
// made-up person: nothing is sent, and there is no account to connect.
import type { ReactNode } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { CopyLine, Fold, HideList, Preview, Switches } from '@/components/claude';
import { Flexa } from '@/components/flexa';
import { Button, Card, Label, Notice, Outside, Row, Screen, Split, T } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { useClaude } from '@/data/claude';
import { config } from '@/lib/config';

export const CONNECTOR_URL = 'https://app.flexmywork.com/api/mcp';
/** Claude's own way to open "Add custom connector" with the name and the address filled in. The person still confirms there. */
const OPEN_CLAUDE = `https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Flexmywork&connectorUrl=${encodeURIComponent(CONNECTOR_URL)}`;
const CLAUDE_CODE = `claude mcp add --transport http flexmywork ${CONNECTOR_URL}`;
const TRY = ['What did I ship this month?', 'Log that I fixed the login page today.', 'Write my appraisal from my log.', 'What is my next step?'];

function Step({ n, children }: { n: number; children: ReactNode }) {
  return <Row style={styles.step} gap={Spacing.two + 2}><View style={styles.number}><T size="sm" bold style={styles.numberText}>{n}</T></View><T style={styles.flex}>{children}</T></Row>;
}

export default function Connect() {
  const c = useClaude();
  const used = c.state?.usage;
  const good = (
    <Card>
      <Label>Good to know</Label>
      {used && <T size="sm">{used.lastUsed ? `Last used ${new Date(used.lastUsed).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}. ${used.today} ${used.today === 1 ? 'request' : 'requests'} today.` : 'Claude has not used your Flexmywork yet.'}</T>}
      <T size="sm" tone="soft">What Claude receives is kept and handled by Anthropic under your own Claude account and its settings. We keep the time of the last use and the number of requests a day, not what was asked.</T>
      <T size="sm" tone="soft">To disconnect, open Connectors in Claude, choose Flexmywork and disconnect. Your log does not change. With every part switched off here, Claude gets your profile and nothing else.</T>
      <Outside href={`${config.site}/privacy`}>Privacy</Outside>
    </Card>
  );
  return (
    <Screen title="Connect Claude" lede="Log your work and ask about it from a chat with Claude. You choose what Claude sees.">
      <Split sideWidth={380}
        side={c.state ? <><Switches info={c.state} save={c.save} /><HideList info={c.state} save={c.save} busy={c.busy} error={c.error} />{good}</> : good}>
        <Card style={styles.hero}>
          <Row style={styles.heroHead} gap={Spacing.three}>
            <Flexa mood="joy" size={64} />
            <View style={styles.flex}><T size="lg" bold>One address, one sign-in</T><T size="sm" tone="soft">Works in Claude on the web, on your desktop and on your phone. You need to add it only once.</T></View>
          </Row>
          <CopyLine main text={CONNECTOR_URL} what="the address" />
          <Step n={1}>Press Open Claude. Your browser goes to Claude with the name and the address filled in.</Step>
          <Step n={2}>Press Add there, then Connect.</Step>
          <Step n={3}>Sign in to Flexmywork as usual, with your password and the emailed code.</Step>
          <Row><Button icon="external-link" onPress={() => { Linking.openURL(OPEN_CLAUDE).catch(() => {}); }}>Open Claude</Button></Row>
          {!c.live && <T size="sm" tone="soft">You are looking around as a guest, so there is no account to connect yet. Sign in first.</T>}
          <T size="xs" tone="soft">Button not working? In Claude open Customize, Connectors, Add, Add custom connector, and paste the address. On a Team or Enterprise plan an owner adds it first.</T>
          <Fold title="Use it in Claude Code">
            <T size="sm" tone="soft">Run this once, then type /mcp in Claude Code and choose flexmywork to sign in.</T>
            <CopyLine text={CLAUDE_CODE} what="the Claude Code command" />
          </Fold>
          {!!config.connectorClient && (
            <Fold title="If Claude asks for a client id">
              <T size="sm" tone="soft">Usually it does not. If it does, open Advanced settings, paste this as the OAuth Client ID and leave the secret empty. It is an identifier, not a password.</T>
              <CopyLine text={config.connectorClient} what="the client id" />
            </Fold>
          )}
        </Card>
        {c.failed ? <Notice error={c.failed} onRetry={c.reload} /> : !c.state ? <Notice loading>Loading what Claude can see.</Notice> : <Preview info={c.state} entries={c.state.entries} />}
        <Card>
          <Label>Things to try</Label>
          {TRY.map((t) => <T key={t} size="sm">&quot;{t}&quot;</T>)}
          <T size="xs" tone="soft">Claude writes only what you tell it, and says which dated entries an answer comes from. It can take back an entry it added in the last 24 hours, and cannot remove anything else.</T>
        </Card>
      </Split>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { borderColor: Brand.orange, borderWidth: 1.5, gap: Spacing.three },
  heroHead: { flexWrap: 'nowrap', alignItems: 'center' },
  step: { alignItems: 'center', flexWrap: 'nowrap' },
  number: { width: 26, height: 26, borderRadius: 13, backgroundColor: Brand.orange, alignItems: 'center', justifyContent: 'center' },
  numberText: { color: '#14161a' },
  flex: { flex: 1 },
});
