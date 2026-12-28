// Chat, on the Website page. On or off, what the answers may use, the person's own
// prepared answers, a box to try it in, and the questions nobody could answer yet.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Card, Done, Field, Label, Pill, Row, T, Tick, Toggle, Warn } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useWebsiteChat, type SiteStats } from '@/data/website-chat';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';
import { messageOf } from '@/lib/api';

import { answer, type AskAnswer } from '../../../../../services/app/src/siteask.mjs';
import { ANSWER_LIMIT, SITE_USES, sameQuestion, type ChatSettings, type Prepared, type SiteUse } from './site';
import type { SiteDesk } from './use-site';

const USE_NAME: Record<SiteUse, string> = { about: 'About', experience: 'Experience', projects: 'Projects', skills: 'Skills', log: 'Recent work', education: 'Education and certificates' };
const STARTERS = ['What is your notice period?', 'What salary do you expect?', 'Do you need a visa?', 'When could you start?', 'Do you work remotely?', 'Would you relocate?', 'Do you take contract work?', 'What kind of work do you prefer?'];

function AnswerForm({ start, taken, onSave, onCancel }: { start: Prepared; taken: string[]; onSave: (one: Prepared) => void; onCancel: () => void }) {
  const [q, setQ] = useState(start.q), [a, setA] = useState(start.a);
  const twice = taken.some((t) => sameQuestion(t, q));
  const tidy = q.trim().replace(/\s+/g, ' ');
  return (
    <View style={styles.form}>
      <Field label="The question" value={q} maxLength={160} onChangeText={setQ} placeholder="What is your notice period?" />
      <Field label="Your answer, word for word" value={a} tall maxLength={600} autoFocus={!!start.q} onChangeText={setA} placeholder="Two months." hint="Anyone who asks can read this." />
      {twice && <T size="xs" tone="soft">You already have an answer to that question.</T>}
      <Row><Button disabled={!tidy || !a.trim() || twice} onPress={() => onSave({ q: tidy, a: a.trim() })}>Save the answer</Button><Button quiet onPress={onCancel}>Cancel</Button></Row>
    </View>
  );
}

function TryIt({ desk }: { desk: SiteDesk }) {
  const theme = useTheme();
  const { site, page } = desk;
  const [q, setQ] = useState('');
  const [out, setOut] = useState<{ q: string; answer: AskAnswer } | null>(null);
  const go = () => { if (page && q.trim()) setOut({ q: q.trim(), answer: answer(page, site.chat, q.trim()) }); };
  return (
    <Card>
      <Label>Try it</Label>
      <T size="sm" tone="soft">Ask what a recruiter might. You get exactly what they would get.</T>
      <Row style={styles.ask}><Field accessibilityLabel="A question to try" value={q} maxLength={300} onChangeText={setQ} onSubmitEditing={go} placeholder="Have you worked with React?" box={styles.flex} /><Button quiet onPress={go} disabled={!q.trim()}>Ask</Button></Row>
      {out && (
        <View style={[styles.out, { backgroundColor: theme.backgroundSelected }]} accessibilityLiveRegion="polite">
          <T size="xs" tone="soft">{out.q}</T>
          {out.answer.kind === 'none' && <T size="sm">Nothing on your page answers this. They would be told so, and offered to write to you.</T>}
          {out.answer.items.map((i, n) => <View key={n}><T size="sm">{i.text}</T><T size="xs" tone="soft">{i.kind === 'prepared' ? 'Your prepared answer' : [i.title, i.where, i.when || i.date].filter(Boolean).join(' · ')}</T></View>)}
          {out.answer.more > 0 && <T size="xs" tone="soft">And {out.answer.more} more on the page.</T>}
        </View>
      )}
    </Card>
  );
}

export function ChatStep({ desk, stats, setStats }: { desk: SiteDesk; stats: SiteStats | null; setStats: (s: SiteStats) => void }) {
  const theme = useTheme();
  const api = useWebsiteChat();
  const { site, can } = desk;
  const { chat } = site;
  const [form, setForm] = useState<{ at: number | null; start: Prepared; from?: string } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const set = (change: Partial<ChatSettings>) => desk.change((now) => ({ ...now, chat: { ...now.chat, ...change } }));
  const full = chat.answers.length >= ANSWER_LIMIT;
  const starters = STARTERS.filter((q) => !chat.answers.some((a) => sameQuestion(a.q, q)));
  const forget = (id: string) => {
    if (!stats) return;
    api.removeQuestion(id).then(() => { setStats({ ...stats, unanswered: stats.unanswered.filter((u) => u.id !== id) }); setProblem(null); }, (e) => setProblem(messageOf(e)));
  };
  const save = (one: Prepared) => {
    const at = form?.at ?? null;
    set({ answers: at === null ? [...chat.answers, one] : chat.answers.map((a, i) => (i === at ? one : a)) });
    track('website_answer_saved', { is_new: at === null });
    if (form?.from) forget(form.from);
    setForm(null);
  };
  const asked = stats?.unanswered ?? [];

  if (!can.chat) return <Card><Label>Chat on your page</Label><T size="sm" tone="soft">This part is not switched on yet. Your page works without it.</T></Card>;
  return (
    <>
      <Card>
        <Label>Chat on your page</Label>
        <Toggle on={chat.ask} onChange={(ask) => { set({ ask }); track('website_chat_changed', { ask, write: chat.write }); }}><T bold>Visitors can ask about you</T></Toggle>
        <T size="sm" tone="soft">Answers are quotes from your page and the answers you prepare. Nothing else in your log can be reached, and the lines behind an answer always show.</T>
        {chat.ask && can.words && <><Toggle on={chat.words !== false} onChange={(words) => set({ words })}><T bold>Say answers in a sentence or two</T></Toggle><T size="sm" tone="soft">Written from the quoted lines only, above them. Your plan has a number of these each month; after that visitors see the quotes alone.</T></>}
        <Toggle on={chat.write} onChange={(write) => { set({ write }); track('website_chat_changed', { ask: chat.ask, write }); }}><T bold>Visitors can write to you</T></Toggle>
        <T size="sm" tone="soft">Their messages come to your Inbox. They never see your email address.{can.mail ? ' When you answer, we send them a short note with a link.' : ' They come back to your answer with a private link.'}</T>
      </Card>
      {chat.ask && (
        <>
          {!site.published && asked.length === 0 ? null : (
            <Card>
              <Label>People asked this</Label>
              {asked.length === 0 && <T size="sm" tone="soft">Nothing is waiting for an answer.</T>}
              {asked.slice(0, 10).map((u) => (
                <View key={u.id} style={[styles.line, { borderColor: theme.line }]}>
                  <T size="sm" bold>{u.q}</T>
                  <Row><T size="xs" tone="soft" style={styles.flex}>{u.n === 1 ? 'Asked once' : `Asked ${u.n} times`}</T><Button quiet icon="edit-2" disabled={full} onPress={() => setForm({ at: null, start: { q: u.q.slice(0, 160), a: '' }, from: u.id })}>Add an answer</Button><Button quiet icon="x" label={`Forget the question: ${u.q}`} onPress={() => forget(u.id)} /></Row>
                  {form?.from === u.id && <AnswerForm start={form.start} taken={chat.answers.map((a) => a.q)} onSave={save} onCancel={() => setForm(null)} />}
                </View>
              ))}
              {problem && <Warn>{problem}</Warn>}
            </Card>
          )}
          <Card>
            <Row style={styles.between}><Label>Your prepared answers</Label><T size="xs" tone="soft">{chat.answers.length} of {ANSWER_LIMIT}</T></Row>
            <T size="sm" tone="soft">For what a page cannot know: notice, pay, a visa. These are matched first, and shown word for word.</T>
            {chat.answers.map((a, i) => (form && form.at === i ? <AnswerForm key={i} start={a} taken={chat.answers.filter((_, n) => n !== i).map((x) => x.q)} onSave={save} onCancel={() => setForm(null)} /> : (
              <View key={i} style={[styles.line, { borderColor: theme.line }]}>
                <T size="sm" bold>{a.q}</T><T size="sm" tone="soft">{a.a}</T>
                <Row><Button quiet icon="edit-2" label={`Change the answer to: ${a.q}`} onPress={() => setForm({ at: i, start: a })}>Change</Button><Button quiet icon="trash-2" label={`Remove the answer to: ${a.q}`} onPress={() => { setForm(null); set({ answers: chat.answers.filter((_, n) => n !== i) }); }}>Remove</Button></Row>
              </View>
            )))}
            {form && form.at === null && !form.from ? <AnswerForm key={form.start.q} start={form.start} taken={chat.answers.map((a) => a.q)} onSave={save} onCancel={() => setForm(null)} /> : !full && (
              <>
                {starters.length > 0 && <T size="xs" tone="soft">Recruiters often ask these. Pick one to answer it.</T>}
                <Row>{starters.map((q) => <Pill key={q} icon="plus" onPress={() => setForm({ at: null, start: { q, a: '' } })}>{q}</Pill>)}</Row>
                <Row><Button quiet icon="plus" onPress={() => setForm({ at: null, start: { q: '', a: '' } })}>Your own question</Button></Row>
              </>
            )}
          </Card>
          <Card>
            <Label>What the answers may use</Label>
            <T size="sm" tone="soft">Only parts that are on your page. Take one off and it is still on the page, but never quoted.</T>
            {SITE_USES.map((u) => <Tick key={u} on={chat.use.includes(u)} label={USE_NAME[u]} onChange={(on) => set({ use: SITE_USES.filter((x) => (x === u ? on : chat.use.includes(x))) })}><T size="sm">{USE_NAME[u]}</T></Tick>)}
            {chat.use.length === 0 && <T size="xs" tone="soft">Only your prepared answers, your place and what you look for are used now.</T>}
          </Card>
          <TryIt desk={desk} />
        </>
      )}
      {!chat.ask && !chat.write && <Done>The chat is off. Your page shows no sign of it.</Done>}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  between: { justifyContent: 'space-between' },
  form: { gap: Spacing.two, paddingVertical: Spacing.one },
  ask: { flexWrap: 'nowrap', alignItems: 'center' },
  out: { borderRadius: 12, padding: Spacing.two + 4, gap: Spacing.two },
  line: { borderTopWidth: 1, paddingTop: Spacing.two + 2, gap: 6 },
});
