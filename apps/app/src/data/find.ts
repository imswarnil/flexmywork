// Finding things in everything a person has: log entries, jobs, companies, projects and skills. The search
// window (components/frame/finder) and the search page (app/search) both use this.
// For a signed-in person entries are searched by the API, by meaning where it can and by words
// otherwise; the short lists (jobs, companies, projects, skills) are matched here by words.
// On sample data everything is matched here.
import type { Href } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';

import { track } from '@/lib/analytics';
import { messageOf } from '@/lib/api';
import { useLive } from '@/lib/session';

import { live, publicName, type Company, type Job, type Project } from './live';
import { useWorkData } from './next';
import { JOBS, OPENINGS, PROFILE, type Entry, type Kind } from './sample';
import { useStore } from './store';
import { useWork } from './work';

export const TYPES = ['Entries', 'Jobs', 'Companies', 'Projects', 'Skills'] as const;
export type Type = (typeof TYPES)[number];
export type Filter = { type?: Type | ''; kind?: Kind | ''; from?: string; to?: string };
const DAY = /^\d{4}-\d{2}-\d{2}$/;
export type Hit = { key: string; title: string; note: string; href: Href; /** For its small picture (components/marks). */ company?: Company; project?: Project };

/** True when every word of the search is somewhere in the text. */
const has = (words: string[], ...text: (string | undefined)[]) => { const all = text.join(' ').toLowerCase(); return words.every((w) => all.includes(w)); };
const dayOf = (daysAgo: number) => { const d = new Date(Date.now() - daysAgo * 86400000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };


export function useFind(query: string, filter: Filter = {}) {
  const isLive = useLive();
  const { entries } = useStore();
  const work = useWork();
  const made = useWorkData();
  const [found, setFound] = useState<Entry[]>([]);
  const [mode, setMode] = useState<'meaning' | 'words' | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [jobs, setJobs] = useState<Job[] | null>(null);

  const text = query.trim();
  const { type = '', kind = '', from = '', to = '' } = filter;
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
      out.Jobs = (jobs ?? []).filter((j) => has(words, j.title, j.company, j.place, j.notes, j.requirements.join(' '))).map((j) => ({ key: j.id, title: j.title, note: [j.company, j.place, j.status].filter(Boolean).join(' · '), href: { pathname: '/jobs', params: { job: j.id } } }));
      out.Companies = work.companies.filter((c) => has(words, c.name, c.role, c.industry, c.place, c.alias)).map((c) => ({ key: c.id, title: c.name, note: [c.role, c.industry, c.confidential ? `shown as "${publicName(c)}"` : ''].filter(Boolean).join(' · '), href: { pathname: '/companies', params: { company: c.id } } as Href, company: c }));
      out.Projects = work.projects.filter((p) => has(words, p.name, p.about, p.tech.join(' '))).map((p) => ({ key: p.id, title: p.name, note: [work.companies.find((c) => c.id === p.companyId)?.name ?? 'Side project', p.tech.slice(0, 4).join(', ')].filter(Boolean).join(' · '), href: { pathname: '/projects', params: { project: p.id } } as Href, project: p }));
      out.Skills = work.skills.filter((s) => has(words, s.name, s.level)).map((s) => ({ key: s.id, title: s.name, note: [s.level, s.wantToLearn ? 'want to learn' : ''].filter(Boolean).join(' · '), href: '/skills' }));
      return out;
    }
    const board = Object.entries(JOBS).flatMap(([stage, list]) => list.map((j) => ({ ...j, stage })));
    out.Jobs = [
      ...board.filter((j) => has(words, j.title, j.company, j.note)).map((j) => ({ key: `b-${j.title}`, title: j.title, note: `${j.company} · ${j.stage}`, href: '/jobs' as Href })),
      ...OPENINGS.filter((j) => !board.some((b) => b.title === j.title) && has(words, j.title, j.company, j.place, j.asks.join(' '))).map((j) => ({ key: `o-${j.title}`, title: j.title, note: `${j.company} · ${j.place} · open job`, href: { pathname: '/jobs', params: { view: 'for-you' } } as Href })),
    ];
    out.Companies = made.companies.filter((c) => has(words, c.name, c.role, c.industry, c.place)).map((c) => ({ key: c.id, title: c.name, note: `${c.role} · ${c.industry}`, href: { pathname: '/companies', params: { company: c.id } } as Href, company: c }));
    out.Projects = made.projects.filter((p) => has(words, p.name, p.about, p.tech.join(' '), p.highlights.join(' '))).map((p) => ({ key: p.id, title: p.name, note: [made.companies.find((c) => c.id === p.companyId)?.name ?? 'Side project', p.tech.slice(0, 4).join(', ')].join(' · '), href: { pathname: '/projects', params: { project: p.id } } as Href, project: p }));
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

  return { text, found, mode, busy, problem, others, groups, total, wantEntries, live: isLive };
}
