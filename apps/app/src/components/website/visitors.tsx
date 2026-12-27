// Visitors, on the Website page: what happened on the public page, as counts. Every number says what it counts, and stands
// beside the same number for the days before. Nobody is in it: we count what is opened, not who opens it.
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';

import { DayBars, NameBars, type Named } from '@/components/bars';
import { Button, Card, Label, More, Notice, Row, Segmented, Stat, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { lineOf } from '@/data/use-load';
import { SPANS, WHO_NAME, useWebsiteChat, type SiteStats, type Span } from '@/data/website-chat';
import { track } from '@/lib/analytics';

import type { Parts } from './parts';
import { PART_NAME } from './site';
import type { SiteDesk } from './use-site';
import { DEVICE_NAME, FROM_NAME, OPEN_NAME, SPAN_NAME, TOPIC_NAME, barsOf, beside, named, namedProjects, shortDay, stepsOf } from './visitors-names';

const NAMES = SPANS.map((s) => SPAN_NAME[s]);
/** A card with a chart of names, what it counts, and what stands there when nothing was counted. */
function Ranked({ title, says, rows, none, of, children }: { title: string; says: string; rows: Named[]; none: string; of?: number; children?: ReactNode }) {
  return <Card style={styles.card}><View style={styles.heading}><Label>{title}</Label><T size="sm" tone="soft">{says}</T></View>{rows.length ? <NameBars rows={rows} of={of} /> : <T size="sm" tone="soft">{none}</T>}{children}</Card>;
}

export function VisitorsStep({ desk, parts, onInbox, onAnswer }: { desk: SiteDesk; parts: Parts; onInbox: () => void; onAnswer: () => void }) {
  const api = useWebsiteChat(), width = useWindowDimensions().width;
  const { live, site } = desk;
  const [span, setSpan] = useState<Span>(30), [tries, setTries] = useState(0);
  const [data, setData] = useState<SiteStats | null>(null), [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    let gone = false;
    api.stats(span).then((s) => { if (!gone) { setData(s); setProblem(null); } }, (e) => { if (!gone) setProblem(lineOf(e)); });
    return () => { gone = true; };
  }, [api, span, tries]);
  const pick = (name: string) => { const next = SPANS[NAMES.indexOf(name)]; setSpan(next); track('website_visitors_opened', { days: next }); };
  const again = () => { setProblem(null); setTries((n) => n + 1); };

  const top = (
    <Row style={styles.between}>
      <Segmented options={NAMES} value={SPAN_NAME[span]} onChange={pick} />
      <Row>{!live && <T size="sm" tone="soft">Made-up numbers, for the made-up person.</T>}{live && <Button quiet icon="refresh-cw" label="Count again" onPress={again} />}</Row>
    </Row>
  );
  if (problem) return <>{top}<Notice error={problem} onRetry={again} /></>;
  if (!data) return <>{top}<Notice loading shape="stats">Counting.</Notice></>;
  // an older API has no such numbers
  if (!data.on || !data.now) return <>{top}<Notice icon="bar-chart-2" title="Not switched on yet">Visits are not counted yet. Your page works without it.</Notice></>;

  const { now } = data, stale = data.span !== span;
  const nothing = !now.visits && !now.asks && !now.talks;
  if (nothing && !data.before.visits) {
    return (
      <>
        {top}
        <Notice icon="bar-chart-2" title={site.published ? `No visits ${span === 1 ? 'today' : `in the last ${span} days`}` : 'Nothing to count yet'}>
          {site.published ? 'When somebody opens your page, it is counted here a few seconds later. Your own visits from this app are not.' : 'Your page is not public. Publish it, share the link, and visits show up here.'}
        </Notice>
      </>
    );
  }
  const weekly = span === 90 && width < 900, period = span === 1 ? 'today' : `in these ${span} days`;
  const projects = namedProjects(now.projects, parts.projects), opened = named(now.open, OPEN_NAME), topics = named(now.topics, TOPIC_NAME);
  const about: Named[] = [...namedProjects(now.askedProjects, parts.projects), ...Object.entries(now.askedSkills).map(([name, value]) => ({ id: `skill ${name}`, name, value }))].sort((a, b) => b.value - a.value).slice(0, 8);
  const who = (counts: typeof now.askers) => named(counts, WHO_NAME);
  const twice = (rows: Named[], total: number, what: string) => { const said = rows.reduce((n, r) => n + r.value, 0); return total > said ? `${total - said} of ${total} ${what} did not say.` : null; };
  const asked = twice(who(now.askers), now.asks, 'questions'), wrote = twice(who(now.writers), now.talks, 'messages');
  return (
    <View style={[styles.all, stale && styles.stale]}>
      {top}
      <View style={styles.stats}>
        <Stat icon="eye" label="Visits" value={now.visits.toLocaleString('en-GB')} note={beside(data, (t) => t.visits)} />
        <Stat icon="users" label="Visitors" value={now.visitors.toLocaleString('en-GB')} note={span === 1 ? beside(data, (t) => t.visitors) : `Counted day by day. ${beside(data, (t) => t.visitors)}`} />
        <Stat icon="help-circle" label="Questions asked" value={now.asks.toLocaleString('en-GB')} note={beside(data, (t) => t.asks)} />
        <Stat icon="message-square" label="Messages to you" value={now.talks.toLocaleString('en-GB')} note={beside(data, (t) => t.talks)} />
      </View>

      {span > 1 && (
        <Card style={styles.chart}>
          <View style={styles.heading}><Label>{weekly ? 'Visits by week' : 'Visits by day'}</Label><T size="sm" tone="soft">A visit is your page being open and in view for two seconds. Point at a bar, or press it, for its numbers.</T></View>
          <DayBars bars={barsOf(data, weekly)} name="Visits" first={weekly ? 'Days' : 'Day'} />
        </Card>
      )}

      <View style={styles.cards}>
        <Ranked title="How far visits went" says="Of all visits, how many came to each step. One visit counts once in each." rows={stepsOf(now)} of={now.visits} none="" />
        <Ranked title="Where they came from" says="The site they pressed your link on, by name only. An app or a typed address shows as straight to you." rows={named(now.from, FROM_NAME)} of={now.visits} none="No visits to say this of." />
        <Ranked title="What they opened" says="In how many visits each kind of thing was opened." rows={opened} of={now.visits} none={`Nothing was opened ${period}.`} />
        <Ranked title="Projects they opened" says="In how many visits each project was opened in full." rows={projects.slice(0, 8)} none={site.sections.cases.show ? `No project was opened ${period}.` : 'Your projects do not open in full. Switch that on in Content.'} />
        <Ranked title="How far down they read" says="In how many visits each part was on the screen for a second." rows={named(now.saw, PART_NAME)} of={now.visits} none="Nothing yet." />
        <Ranked title="Phone or computer" says="What each visit was made with." rows={named(now.device, DEVICE_NAME)} of={now.visits} none="Nothing yet." />
      </View>

      <View style={styles.heading}><T size="xl" bold accessibilityRole="header">The chat</T><T size="sm" tone="soft">Counted by subject. We keep the words of a question only when your page had no answer to it.</T></View>
      {!site.chat.ask && !site.chat.write && !now.asks && !now.talks ? <Card><T size="sm" tone="soft">The chat is off, so there is nothing to count. You can switch it on in Chat.</T></Card> : (
        <View style={styles.cards}>
          <Ranked title="What they asked about" says="Each question counts under one subject." rows={topics} of={now.asks} none={`No questions ${period}.`} />
          <Ranked title="Projects and skills they asked for" says="Named in a question, or in the answer it got." rows={about} none={`None by name ${period}.`} />
          <Ranked title="Who they said they are" says="Asking and writing. Only if they chose to say, and we do not check it." none="Nobody has said yet."
            rows={who(Object.fromEntries(Object.keys(WHO_NAME).map((k) => [k, (now.askers[k] ?? 0) + (now.writers[k] ?? 0)])))}>
            {(asked || wrote) && <T size="sm" tone="soft">{[asked, wrote].filter(Boolean).join(' ')}</T>}
          </Ranked>
          <Card style={styles.card}>
            <View style={styles.heading}><Label>What we could not answer</Label><T size="sm" tone="soft">{now.unanswered === 1 ? '1 question' : `${now.unanswered} questions`} {period} had no answer on your page. These are waiting, from the last 90 days.</T></View>
            {data.unanswered.length === 0 ? <T size="sm" tone="soft">Nothing is waiting.</T> : <NameBars rows={data.unanswered.slice(0, 6).map((u) => ({ id: u.id, name: u.q, value: u.n }))} />}
            {data.unanswered.length > 0 && <More onPress={onAnswer}>Prepare an answer</More>}
          </Card>
        </View>
      )}
      <Row style={styles.between}><T size="sm" tone="soft" style={styles.note}>Counts only. We do not know who a visitor is unless they write to you, and we keep no address of theirs. The same person on two days counts as two visitors. Robots we know, and your own visits from this app, are left out. A day ends at midnight UTC and is kept for 13 months{data.since ? `. The first in view here is ${shortDay(data.since)}` : ''}.</T><More onPress={onInbox}>Open your Inbox</More></Row>
    </View>
  );
}

/** One line in the editor: how the last seven days went. */
export function WeekLine({ onOpen }: { onOpen: () => void }) {
  const api = useWebsiteChat();
  const [week, setWeek] = useState<SiteStats | null>(null);
  useEffect(() => { let gone = false; api.stats(7).then((s) => { if (!gone) setWeek(s); }, () => {}); return () => { gone = true; }; }, [api]);
  if (!week?.on || !week.now) return null;
  const { visits, asks, talks } = week.now, n = (v: number, one: string) => `${v} ${v === 1 ? one : `${one}s`}`;
  return <Card><Row style={styles.between}><Label>Your last seven days</Label><More onPress={onOpen}>See visitors</More></Row><T size="sm">{visits ? `${n(visits, 'visit')}, ${n(asks, 'question')} and ${n(talks, 'message')}.` : 'Nobody came by yet. Share the link where people already read you.'}</T>{visits > 0 && <T size="sm" tone="soft">{beside(week, (t) => t.visits)}.</T>}</Card>;
}

const styles = StyleSheet.create({
  all: { gap: Spacing.three },
  stale: { opacity: 0.55 },
  between: { justifyContent: 'space-between' },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  cards: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three, alignItems: 'stretch' },
  card: { flexGrow: 1, flexShrink: 1, flexBasis: 300, minWidth: 0, gap: Spacing.three },
  chart: { gap: Spacing.three },
  heading: { gap: 3 },
  note: { flex: 1, minWidth: 240, maxWidth: 760 },
});
