// Ask your log: a question, and an answer made only of the person's own entries, word for word,
// each with its day. Nothing is written for them: the entries that match are shown, grouped the way
// the API groups them (best match, by month, by project, by company), with filters to narrow them.
// A signed-in person asks their saved log; a guest asks the made-up one, in the browser.
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { DateField, dateLabel } from '@/components/date-field';
import { Icon } from '@/components/icon';
import { Drop, MenuItem } from '@/components/popover';
import { SkillIcon } from '@/components/skill-icon';
import { Button, Card, Label, Notice, Pill, Row, Screen, Segmented, Split, T, Toggle, Warn } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { monthLabel } from '@/data/live';
import { useNext, useWorkData, type Answer, type AskFilter, type Quote } from '@/data/next';
import { KIND, type Kind } from '@/data/sample';
import { spanLabel } from '@/data/span';
import { lineOf } from '@/data/use-load';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';

const GROUPS = ['Best match', 'By month', 'By project', 'By company'] as const;
type Group = (typeof GROUPS)[number];
const GROUP_KEY: Record<Group, 'best' | 'month' | 'project' | 'company'> = { 'Best match': 'best', 'By month': 'month', 'By project': 'project', 'By company': 'company' };
const KINDS: Kind[] = ['shipped', 'learned', 'helped'];
const IDEAS = ['What did I ship last month?', 'Where did I help someone?', 'What did I learn this year?', 'What did I make faster?'];
const n = (count: number) => `${count} ${count === 1 ? 'entry' : 'entries'}`;

function QuoteRow({ quote, where }: { quote: Quote; where: boolean }) {
  const theme = useTheme();
  return (
    <View style={[styles.quote, { borderColor: KIND[quote.kind]?.color ?? theme.line }]}>
      <T selectable>{quote.text}</T>
      <Row gap={6}>
        <T size="xs" bold>{quote.dateFrom ? spanLabel({ from: quote.dateFrom, to: quote.dateTo ?? '' }) : dateLabel(quote.date)}</T>
        <Pill dot={KIND[quote.kind]?.color}>{KIND[quote.kind]?.label ?? quote.kind}</Pill>
        {where && quote.project !== '' && <Pill icon="folder">{quote.project}</Pill>}
        {where && quote.company !== '' && <Pill icon="briefcase">{quote.company}</Pill>}
        {quote.private && <Pill icon="lock">Private</Pill>}
        {quote.tags.slice(0, 4).map((t) => <T key={t} size="xs" tone="soft">#{t}</T>)}
      </Row>
    </View>
  );
}

export default function Ask() {
  const theme = useTheme();
  const router = useRouter();
  const next = useNext();
  const work = useWorkData();
  const [text, setText] = useState('');
  const [filter, setFilter] = useState<AskFilter>({});
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [state, setState] = useState<'idle' | 'busy'>('idle');
  const [problem, setProblem] = useState<string | null>(null);
  const [group, setGroup] = useState<Group>('Best match');
  const [asked, setAsked] = useState<string[]>([]);
  const filtered = Object.values(filter).some((v) => v !== undefined && v !== '' && v !== false);

  const ask = async (q = text, f = filter) => {
    const clean = q.trim().slice(0, 200);
    if (!clean && !Object.values(f).some(Boolean)) { setProblem('Write a question, or choose a filter.'); return; }
    setState('busy'); setProblem(null); setText(clean); setFilter(f);
    try {
      const out = await next.ask(clean, f);
      setAnswer(out);
      if (clean) setAsked((all) => [clean, ...all.filter((x) => x !== clean)].slice(0, 6));
      track('ask_sent', { results: out.count, mode: out.mode, with_filter: Object.values(f).some(Boolean) });
    } catch (e) { setProblem(lineOf(e)); }
    setState('idle');
  };
  const change = (patch: AskFilter) => { const f = { ...filter, ...patch }; setFilter(f); if (answer) ask(text, f); };
  const byId = new Map((answer?.quotes ?? []).map((x) => [x.id, x]));
  const pick = (ids: string[]) => ids.map((id) => byId.get(id)).filter((x): x is Quote => !!x);
  const project = work.projects.find((p) => p.id === filter.projectId);
  const ideas = [...IDEAS, ...work.projects.slice(0, 2).map((p) => `What did I do on ${p.name}?`)];

  const sections: { key: string; title: string; note: string; quotes: Quote[] }[] = !answer ? []
    : group === 'By month' ? answer.byMonth.map((g) => ({ key: g.month, title: monthLabel(g.month), note: n(g.count), quotes: pick(g.ids) }))
    : group === 'By project' ? answer.byProject.map((g) => ({ key: g.projectId || 'none', title: g.project || 'No project', note: [g.company, n(g.count)].filter(Boolean).join(' · '), quotes: pick(g.ids) }))
    : group === 'By company' ? answer.byCompany.map((g) => ({ key: g.companyId || 'none', title: g.company || 'No company', note: n(g.count), quotes: pick(g.ids) }))
    : [{ key: 'best', title: '', note: '', quotes: answer.quotes }];

  return (
    <Screen title="Ask your log" lede="The answer is made only of what you wrote, word for word, each line with its day. Nothing is added.">
      <Split sideWidth={320}
        side={<>
          <Card>
            <Label>Narrow it</Label>
            <View style={styles.block}>
              <T size="xs" tone="soft">Kind</T>
              <Row><Pill selected={!filter.kind} onPress={() => change({ kind: undefined })}>Any</Pill>{KINDS.map((k) => <Pill key={k} dot={KIND[k].color} selected={filter.kind === k} onPress={() => change({ kind: filter.kind === k ? undefined : k })}>{KIND[k].label}</Pill>)}</Row>
            </View>
            {work.projects.length > 0 && (
              <View style={styles.block}>
                <T size="xs" tone="soft">Project</T>
                <Row><Drop icon="folder" hint="Project" width={280} label={project?.name ?? 'Any project'} menu={(close) => <>
                  <MenuItem selected={!filter.projectId} onPress={() => { close(); change({ projectId: undefined }); }}>Any project</MenuItem>
                  {work.projects.map((p) => <MenuItem key={p.id} selected={filter.projectId === p.id} onPress={() => { close(); change({ projectId: p.id }); }}>{p.name}</MenuItem>)}
                </>} /></Row>
              </View>
            )}
            <View style={styles.dates}>
              <DateField label="From" value={filter.from ?? ''} onChange={(from) => change({ from: from || undefined })} box={styles.flex} />
              <DateField label="To" value={filter.to ?? ''} onChange={(to) => change({ to: to || undefined })} box={styles.flex} />
            </View>
            <Toggle icon="lock" on={!!filter.includePrivate} onChange={(includePrivate) => change({ includePrivate: includePrivate || undefined })}>Include my private entries</Toggle>
            {filtered && <Row><Button quiet icon="x" onPress={() => { setFilter({}); if (answer) ask(text, {}); }}>Clear the filters</Button></Row>}
          </Card>
          <Card>
            <Label>Try asking</Label>
            <Row>{ideas.map((q) => <Pill key={q} onPress={() => ask(q, filter)}>{q}</Pill>)}</Row>
          </Card>
          {asked.length > 0 && <Card><Label>Asked just now</Label><Row>{asked.map((q) => <Pill key={q} icon="rotate-ccw" onPress={() => ask(q, filter)}>{q}</Pill>)}</Row><T size="xs" tone="soft">Kept until you leave this page. Questions are not saved.</T></Card>}
          <Card><Label>What it leaves out</Label><T size="sm" tone="soft">Entries you marked private, unless you switch them on above. They are for your eyes only either way.</T></Card>
        </>}>
        <Card style={styles.ask}>
          <Icon name="search" size={18} tone="soft" />
          <TextInput value={text} onChangeText={setText} onSubmitEditing={() => ask()} maxLength={200} returnKeyType="search" placeholder="Ask about your work" placeholderTextColor={theme.textSecondary} accessibilityLabel="Your question" style={[styles.input, { color: theme.text }]} />
          <Button icon="arrow-right" onPress={() => ask()} disabled={state === 'busy'}>{state === 'busy' ? 'Looking.' : 'Ask'}</Button>
        </Card>
        {problem && <Warn>{problem}</Warn>}
        {state === 'busy' && !answer && <Notice loading>Reading your log.</Notice>}
        {!answer && state === 'idle' && <Notice flexa="happy" icon="message-circle" title="Ask anything about your work.">We look through your entries and show you the ones that answer it, in your own words. For example: what did I ship last month?</Notice>}
        {answer && (answer.count === 0 ? (
          <Notice icon="inbox" title="Nothing in your log matches that." action={<Row>{filtered && <Button quiet icon="x" onPress={() => ask(text, {})}>Ask without the filters</Button>}<Button quiet icon="edit-3" onPress={() => router.navigate('/log')}>Open the log</Button></Row>}>
            {answer.privateLeftOut > 0 ? `${n(answer.privateLeftOut)} marked private ${answer.privateLeftOut === 1 ? 'matches' : 'match'} and ${answer.privateLeftOut === 1 ? 'was' : 'were'} left out.` : 'We only answer from what you wrote, so there is nothing to show. Try other words, or write it down the next time it happens.'}
          </Notice>
        ) : <>
          <Card>
            <Row gap={Spacing.two}><View style={styles.spark}><Icon name="message-circle" size={12} color="#fff" /></View><Label>From your log</Label></Row>
            <T size="lg" bold accessibilityLiveRegion="polite">{n(answer.count)}{answer.range ? (answer.range.from === answer.range.to ? `, ${dateLabel(answer.range.from)}` : `, ${dateLabel(answer.range.from)} to ${dateLabel(answer.range.to)}`) : ''}</T>
            <T size="sm" tone="soft">{answer.mode === 'meaning' ? 'Found by what the question means.' : 'Found by the words in the question.'}{(answer.total ?? answer.count) > answer.count ? ` ${answer.total} matched; the ${answer.count} best are shown.` : ''}{answer.privateLeftOut > 0 ? ` ${n(answer.privateLeftOut)} marked private left out.` : ''}</T>
            {answer.skills.length > 0 && <Row gap={6}><T size="xs" tone="soft">Seen in them</T>{answer.skills.slice(0, 8).map((s) => <Pill key={s.name} lead={<SkillIcon name={s.name} icon={s.icon} size={12} />}>{s.name} {s.count}</Pill>)}</Row>}
            {answer.followUps.length > 0 && <Row gap={6}><T size="xs" tone="soft">Narrow it</T>{answer.followUps.map((f) => <Pill key={f.label} icon="filter" onPress={() => { track('ask_follow_up_used'); ask(text, { ...filter, ...f.filter }); }}>{f.label}</Pill>)}</Row>}
          </Card>
          <Segmented options={GROUPS} value={group} onChange={(g) => { setGroup(g); track('ask_group_changed', { by: GROUP_KEY[g] }); }} />
          {sections.map((s) => (
            <Card key={s.key}>
              {s.title !== '' && <Row style={styles.between}><T bold>{s.title}</T><T size="xs" tone="soft">{s.note}</T></Row>}
              {s.quotes.map((x) => <QuoteRow key={x.id} quote={x} where={group !== 'By project'} />)}
            </Card>
          ))}
        </>)}
      </Split>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  between: { justifyContent: 'space-between', gap: Spacing.three },
  block: { gap: 4 },
  dates: { flexDirection: 'row', gap: Spacing.two },
  ask: { flexDirection: 'row', alignItems: 'center', paddingVertical: Spacing.two + 2 },
  input: { flex: 1, minWidth: 0, fontSize: 16, paddingVertical: Spacing.two, ...({ outlineStyle: 'none' } as object) },
  spark: { width: 22, height: 22, borderRadius: 11, backgroundColor: Brand.orange, alignItems: 'center', justifyContent: 'center' },
  quote: { borderLeftWidth: 3, paddingLeft: Spacing.two + 4, paddingVertical: 2, gap: 6 },
});
