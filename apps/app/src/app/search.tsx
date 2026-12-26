// One search over everything a person has: log entries, jobs, companies, projects and skills. The
// words come from the search box in the app's top bar (kept in the store, never in the address).
// For a signed-in person entries are searched by the API, by meaning where it can and by words
// otherwise; the short lists (jobs, companies, projects, skills) are matched here by words.
// On sample data everything is matched here.
import { useRouter, type Href } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Choice, formStyles } from '@/components/forms';
import { DateField } from '@/components/date-field';
import { Card, Label, Notice, Pill, Row, Screen, T, Warn } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { live, publicName, type Job } from '@/data/live';
import { useWorkData } from '@/data/next';
import { JOBS, KIND, OPENINGS, PROFILE, type Entry, type Kind } from '@/data/sample';
import { whenOf } from '@/data/span';
import { useStore } from '@/data/store';
import { useWork } from '@/data/work';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';
import { messageOf } from '@/lib/api';
import { useLive } from '@/lib/session';

const TYPES = ['Entries', 'Jobs', 'Companies', 'Projects', 'Skills'] as const;
type Type = (typeof TYPES)[number];
const KINDS = Object.keys(KIND) as Kind[];
const DAY = /^\d{4}-\d{2}-\d{2}$/;
type Hit = { key: string; title: string; note: string; href: Href };

/** True when every word of the search is somewhere in the text. */
const has = (words: string[], ...text: (string | undefined)[]) => { const all = text.join(' ').toLowerCase(); return words.every((w) => all.includes(w)); };
const dayOf = (daysAgo: number) => { const d = new Date(Date.now() - daysAgo * 86400000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export default function Search() {
  const theme = useTheme();
  const router = useRouter();
  const isLive = useLive();
  const { query, entries } = useStore();
  const work = useWork();
  const made = useWorkData();
  const [type, setType] = useState<Type | ''>('');
  const [kind, setKind] = useState<Kind | ''>('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [found, setFound] = useState<Entry[]>([]);
  const [mode, setMode] = useState<'meaning' | 'words' | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [jobs, setJobs] = useState<Job[] | null>(null);

  const text = query.trim();
  const words = useMemo(() => text.toLowerCase().split(/\s+/).filter(Boolean), [text]);
  const datesOk = (!from || DAY.test(from)) && (!to || DAY.test(to));
  const wantEntries = !type || type === 'Entries';

  // Signed in: the jobs list is fetched once, the first time something is searched.
  useEffect(() => {
    if (!isLive || jobs !== null || !text) return;
    let gone = false;
    live.jobs().then((all) => { if (!gone) setJobs(all); }, () => { if (!gone) setJobs([]); });
    return () => { gone = true; };
  }, [isLive, jobs, text]);

  // Entries. Signed in: ask the API, half a second after the last key (each search counts towards a daily limit).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- clearing old results when the box is emptied
    if (!text || !wantEntries || !datesOk) { setFound([]); setMode(null); setBusy(false); return; }
    if (!isLive) {
      setFound(entries.filter((e) => (!kind || e.kind === kind) && (!from || dayOf(e.daysAgo) >= from) && (!to || dayOf(e.daysAgo) <= to) && has(words, e.text, e.tags.join(' '), e.project, e.link)).slice(0, 30));
      setMode('words');
      return;
    }
    let gone = false;
    setBusy(true);
    const timer = setTimeout(() => {
      live.search(text, { kind: kind || undefined, from: from || undefined, to: to || undefined, limit: 20 }).then(
        (out) => { if (gone) return; setFound(out.results.map((r) => r.entry)); setMode(out.mode); setProblem(null); setBusy(false); track('search_used', { results: out.results.length }); },
        (e) => { if (gone) return; setProblem(messageOf(e)); setFound([]); setBusy(false); },
      );
    }, 500);
    return () => { gone = true; clearTimeout(timer); };
  }, [isLive, text, words, kind, from, to, wantEntries, datesOk, entries]);

  const others = useMemo(() => {
    const out: Record<Exclude<Type, 'Entries'>, Hit[]> = { Jobs: [], Companies: [], Projects: [], Skills: [] };
    if (!words.length) return out;
    if (isLive) {
      out.Jobs = (jobs ?? []).filter((j) => has(words, j.title, j.company, j.place, j.notes, j.requirements.join(' '))).map((j) => ({ key: j.id, title: j.title, note: [j.company, j.place, j.status].filter(Boolean).join(' · '), href: '/jobs' }));
      out.Companies = work.companies.filter((c) => has(words, c.name, c.role, c.industry, c.place, c.alias)).map((c) => ({ key: c.id, title: c.name, note: [c.role, c.industry, c.confidential ? `shown as "${publicName(c)}"` : ''].filter(Boolean).join(' · '), href: { pathname: '/companies', params: { company: c.id } } as Href }));
      out.Projects = work.projects.filter((p) => has(words, p.name, p.about, p.tech.join(' '))).map((p) => ({ key: p.id, title: p.name, note: [work.companies.find((c) => c.id === p.companyId)?.name ?? 'Side project', p.tech.slice(0, 4).join(', ')].filter(Boolean).join(' · '), href: { pathname: '/projects', params: { project: p.id } } as Href }));
      out.Skills = work.skills.filter((s) => has(words, s.name, s.level)).map((s) => ({ key: s.id, title: s.name, note: [s.level, s.wantToLearn ? 'want to learn' : ''].filter(Boolean).join(' · '), href: '/skills' }));
      return out;
    }
    const board = Object.entries(JOBS).flatMap(([stage, list]) => list.map((j) => ({ ...j, stage })));
    out.Jobs = [
      ...board.filter((j) => has(words, j.title, j.company, j.note)).map((j) => ({ key: `b-${j.title}`, title: j.title, note: `${j.company} · ${j.stage}`, href: '/jobs' as Href })),
      ...OPENINGS.filter((j) => !board.some((b) => b.title === j.title) && has(words, j.title, j.company, j.place, j.asks.join(' '))).map((j) => ({ key: `o-${j.title}`, title: j.title, note: `${j.company} · ${j.place} · open job`, href: { pathname: '/jobs', params: { view: 'for-you' } } as Href })),
    ];
    out.Companies = made.companies.filter((c) => has(words, c.name, c.role, c.industry, c.place)).map((c) => ({ key: c.id, title: c.name, note: `${c.role} · ${c.industry}`, href: { pathname: '/companies', params: { company: c.id } } as Href }));
    out.Projects = made.projects.filter((p) => has(words, p.name, p.about, p.tech.join(' '), p.highlights.join(' '))).map((p) => ({ key: p.id, title: p.name, note: [made.companies.find((c) => c.id === p.companyId)?.name ?? 'Side project', p.tech.slice(0, 4).join(', ')].join(' · '), href: { pathname: '/projects', params: { project: p.id } } as Href }));
    out.Skills = PROFILE.skills.filter((s) => has(words, s)).map((s) => ({ key: s, title: s, note: 'on your profile', href: '/skills' }));
    return out;
  }, [isLive, words, jobs, work.companies, work.projects, work.skills, made]);

  const groups = (['Jobs', 'Companies', 'Projects', 'Skills'] as const).filter((t) => !type || type === t);
  const total = (wantEntries ? found.length : 0) + groups.reduce((n, t) => n + others[t].length, 0);
  // On sample data nothing is fetched, so count the search here, once the typing has stopped.
  useEffect(() => {
    if (isLive || !text) return;
    const timer = setTimeout(() => track('search_used', { results: total }), 1200);
    return () => clearTimeout(timer);
  }, [isLive, text, total]);

  return (
    <Screen title="Search" lede="Entries, jobs, companies, projects and skills, in one place. Type in the box at the top.">
      <Card>
        <Choice label="Look in" none="Everything" options={TYPES} value={type} onChange={setType} />
        {wantEntries && <>
          <Choice label="Kind of entry" none="Any" options={KINDS} names={(k) => KIND[k].label} value={kind} onChange={setKind} />
          <View style={formStyles.grid}>
            <DateField label="Entries from" value={from} onChange={setFrom} box={formStyles.third} placeholder="Any day" />
            <DateField label="Entries up to" value={to} onChange={setTo} box={formStyles.third} placeholder="Any day" />
          </View>
        </>}
      </Card>

      {!text ? <Notice title="What are you looking for?">Type a word or a question in the search box at the top, like &quot;migration&quot; or &quot;what did I do about slow pages&quot;.</Notice> : <>
        <Row style={styles.between}>
          <T size="sm" tone="soft" accessibilityLiveRegion="polite">{busy ? 'Searching.' : `${total} ${total === 1 ? 'result' : 'results'} for "${text}"`}</T>
          {wantEntries && mode && !busy && isLive && <Pill>{mode === 'meaning' ? 'Entries matched by meaning' : 'Entries matched by words'}</Pill>}
        </Row>
        {problem && <Warn>{problem}</Warn>}

        {wantEntries && (found.length > 0 || busy) && (
          <Card>
            <Row style={styles.between}><Label>Entries</Label><T size="xs" tone="soft">{found.length}</T></Row>
            {busy && found.length === 0 && <T size="sm" tone="soft">Searching your log.</T>}
            {found.map((e) => (
              <Pressable key={e.id} onPress={() => router.navigate('/log')} accessibilityRole="link" style={[styles.hit, { borderColor: theme.line }]}>
                <Row><View style={[styles.dot, { backgroundColor: KIND[e.kind].color }]} /><T size="xs" tone="soft" mono>{whenOf(e)} · {KIND[e.kind].label}</T>{e.sensitive && <Pill icon="lock">Private</Pill>}</Row>
                <T>{e.text}</T>
                {(e.tags.length > 0 || e.project) && <Row>{e.tags.map((t) => <Pill key={t}>#{t}</Pill>)}{e.project && <Pill icon="folder">{e.project}</Pill>}</Row>}
              </Pressable>
            ))}
          </Card>
        )}
        {groups.filter((t) => others[t].length > 0).map((t) => (
          <Card key={t}>
            <Row style={styles.between}><Label>{t}</Label><T size="xs" tone="soft">{others[t].length}</T></Row>
            {others[t].map((h) => (
              <Pressable key={h.key} onPress={() => router.navigate(h.href)} accessibilityRole="link" style={[styles.hit, { borderColor: theme.line }]}>
                <T bold>{h.title}</T>
                {h.note !== '' && <T size="sm" tone="soft">{h.note}</T>}
              </Pressable>
            ))}
          </Card>
        ))}
        {!busy && !problem && total === 0 && <Notice title="Nothing matches that.">Try fewer words, another word for the same thing, or take a filter off.</Notice>}
      </>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  between: { justifyContent: 'space-between', gap: Spacing.two },
  dot: { width: 8, height: 8, borderRadius: 4 },
  hit: { gap: 4, paddingVertical: Spacing.two, borderTopWidth: 1 },
});
