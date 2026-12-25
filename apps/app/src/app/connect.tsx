// Connect Claude: what the connector is, what Claude can and cannot do through it, and how to set
// it up. The connector is an MCP server at /api/mcp (services/app/API.md). The same page is shown
// to a guest: it only explains. The steps follow docs/connector.md and are shown only once the
// connector's client id is set (EXPO_PUBLIC_CONNECTOR_CLIENT); until then the page says it is being switched on.
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card, Check, Label, Pill, Row, Screen, Split, T } from '@/components/ui';
import { Brand, Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { config } from '@/lib/config';
import { useLive } from '@/lib/session';

export const CONNECTOR_URL = 'https://app.flexmywork.com/api/mcp';
const TOOLS: [string, string][] = [
  ['Add an entry', 'Tell Claude what you did and it writes the entry, with the kind, tags, project and date you give. It is marked as written from Claude.'],
  ['Search your log', 'Ask a question, like "what did I do about slow pages this year?", and Claude gets the entries that match best.'],
  ['List recent entries', 'The newest entries, a page at a time, for a weekly summary or an appraisal.'],
  // It cannot edit or remove an entry, read saved jobs or the resume, or change the profile.
  ['Read your profile', 'Your name, headline, target role, companies, projects and skills, so answers fit you.'],
];

function Mono({ children }: { children: string }) {
  const theme = useTheme();
  return <View style={[styles.address, { borderColor: theme.line, backgroundColor: theme.background }]}><T size="sm" selectable style={{ fontFamily: Fonts?.mono }}>{children}</T></View>;
}
function Step({ n, children }: { n: number; children: ReactNode }) {
  return <Row style={styles.step}><T bold>{n}.</T><T style={styles.flex}>{children}</T></Row>;
}

export default function Connect() {
  const live = useLive();
  const client = config.connectorClient;
  return (
    <Screen title="Connect Claude" lede="Log your work and ask your log from a chat with Claude, without opening this app.">
      <Split
        side={<>
          <Card>
            <Label>What Claude never gets</Label>
            <Check done>Entries you marked private</Check>
            <Check done>The name of a confidential company, or of its projects: your own description is used in their place</Check>
            <Check done>Your documents, your password or your sign-in</Check>
            <Check done>Anyone else&apos;s log: the connector signs in as you and reads only your space</Check>
          </Card>
          <Card>
            <Label>The same rules as here</Label>
            <T size="sm" tone="soft">Entries added from Claude go through the same checks and daily limits as entries written in the app. Text that looks like a key or a password is refused there too.</T>
          </Card>
        </>}>
        <Card>
          <Label>What it is</Label>
          <T>A connector lets Claude use your Flexmywork log as you: it can add an entry when you say what you did, and look things up when you ask. Your log stays here. Claude sees only what it asks for in that chat.</T>
        </Card>
        <Card>
          <Label>What Claude can do</Label>
          {TOOLS.map(([name, what]) => <View key={name} style={styles.tool}><T bold>{name}</T><T size="sm" tone="soft">{what}</T></View>)}
        </Card>
        <Card>
          <Label>What it cannot do</Label>
          <T size="sm" tone="soft">Claude cannot change or remove an entry, read your saved jobs or your resume, or change your profile. The daily limits are the same as here: 100 new entries and 200 searches.</T>
        </Card>
        <Card>
          <Row style={styles.between}><Label>How to connect</Label>{!client && <Pill dot={Brand.sun}>Being switched on</Pill>}</Row>
          {client ? <>
            {!live && <T size="sm" tone="soft">Guest mode has no account to connect. Sign in first.</T>}
            <Step n={1}>In Claude, open Settings, then Connectors, then Add custom connector.</Step>
            <Step n={2}>Name it Flexmywork and give it this address:</Step>
            <Mono>{CONNECTOR_URL}</Mono>
            <Step n={3}>Open Advanced settings and paste this as the OAuth Client ID. Leave the client secret empty. It is an identifier, not a password.</Step>
            <Mono>{client}</Mono>
            <Step n={4}>Press Connect. The Flexmywork sign-in page opens: sign in as usual, with your password and then the emailed code.</Step>
            <Step n={5}>Back in Claude, switch the connector on in a chat and try: &quot;List my last five log entries.&quot;</Step>
          </> : <>
            <T size="sm" tone="soft">The connector is built and is being switched on. When it is, the steps will be listed here. You will add it in Claude as a custom connector with this address, then sign in with your Flexmywork account{live ? '' : ' (guest mode has no account to connect)'}:</T>
            <Mono>{CONNECTOR_URL}</Mono>
          </>}
          <T size="xs" tone="soft">To disconnect, open Settings, Connectors, Flexmywork in Claude and press Disconnect. That does not change your log.</T>
        </Card>
      </Split>
    </Screen>
  );
}

const styles = StyleSheet.create({
  between: { justifyContent: 'space-between', gap: Spacing.two },
  tool: { gap: 2 },
  step: { alignItems: 'flex-start', gap: Spacing.two, flexWrap: 'nowrap' },
  flex: { flex: 1 },
  address: { borderWidth: 1, borderRadius: 12, padding: Spacing.two + 4 },
});
