// A person's skills with what their own log says about each (`GET skill-evidence`), the ones the log names that
// are not in the list yet, and their strengths. The same for a signed-in person (saved to their account) and
// for a guest (the made-up person's, in memory until the page is reloaded).
import { useMemo, useSyncExternalStore } from 'react';

import { track } from '@/lib/analytics';
import { api } from '@/lib/api';
import { useLive } from '@/lib/session';

import type { Skill, SkillPatch } from './live';
import { sampleEvidence, sampleSkills, sampleStrengths } from './sample-skills';
import { useStore } from './store';
import { lineOf, useLoad } from './use-load';
import { useWork } from './work';

/** One line of the person's own words that names a skill. `date` is '' when only the months are known. */
export type Line = { from: 'entry' | 'project'; id: string; date: string; text: string; project: string };
export type Seen = { count: number; first: string; last: string; projects: { id: string; name: string }[]; lines: Line[] };
export type Found = Seen & { name: string; icon?: string };
export type Evidence = { skills: (Seen & { id: string })[]; found: Found[]; ignored: string[]; helped: { count: number; lines: Line[] } };
export type Proof = { entryId: string; date: string; text: string };
/** `work` is something the person works on; `doing` is what they do about it. Only they ever see these. */
export type Strength = { id: string; kind: 'strength' | 'work'; title: string; text: string; doing: string; skills: string[]; proof: Proof[]; createdAt: string; updatedAt: string };
export type StrengthDraft = Partial<Omit<Strength, 'createdAt' | 'updatedAt'>>;

export const NOTHING: Seen = { count: 0, first: '', last: '', projects: [], lines: [] };
const EMPTY: Evidence = { skills: [], found: [], ignored: [], helped: { count: 0, lines: [] } };

export type SkillData = {
  live: boolean; skills: Skill[]; loading: boolean; failed: string | null; reload: () => void;
  /** Each answers null when it worked, or a plain line that says why it did not. */
  save: (s: SkillPatch) => Promise<string | null>; remove: (id: string) => Promise<string | null>;
  /** What the log says about a skill in the list. */ seen: (s: Skill) => Seen;
  evidence: Evidence; reading: boolean; unread: string | null; readAgain: () => void;
  /** Sets a suggestion aside for good. */ ignore: (name: string) => Promise<string | null>;
};
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const finder = (e: Evidence) => { const by = new Map(e.skills.map((s) => [s.id, s])); return (s: Skill): Seen => by.get(s.id) ?? e.found.find((f) => same(f.name, s.name)) ?? NOTHING; };

function useLiveSkills(on: boolean): SkillData {
  const work = useWork();
  const { data, setData, loading, error, reload } = useLoad(async () => (on ? { ...EMPTY, ...(await api.get<Partial<Evidence>>('/skill-evidence')) } : EMPTY), String(on));
  return useMemo(() => {
    const evidence = data ?? EMPTY;
    return {
      live: true, skills: work.skills, loading: work.loading, failed: work.failed, reload: work.reload, save: work.saveSkill, remove: work.removeSkill,
      seen: finder(evidence), evidence: { ...evidence, found: evidence.found.filter((f) => !work.skills.some((s) => same(s.name, f.name))) }, reading: loading && !data, unread: error, readAgain: reload,
      ignore: (name) => api.post('/skill-ignore', { name, ignore: true }).then(() => { setData((e) => e && { ...e, found: e.found.filter((f) => !same(f.name, name)), ignored: [...e.ignored, name] }); track('skill_suggestion', { added: false }); return null; }, lineOf),
    };
  }, [work, data, setData, loading, error, reload]);
}

// ---- A guest's, in memory and shared by every page ----
type Made = { skills: Skill[]; ignored: string[]; strengths: Strength[] };
let made: Made | null = null, n = 0;
const heard = new Set<() => void>();
const read = () => (made ??= { skills: sampleSkills(), ignored: [], strengths: sampleStrengths() });
const write = (next: Partial<Made>) => { made = { ...read(), ...next }; heard.forEach((f) => f()); };
const hear = (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; };
const useMade = () => useSyncExternalStore(hear, read, read);

function useSampleSkills(): SkillData {
  const { skills, ignored } = useMade();
  const { entries } = useStore();
  return useMemo(() => {
    const evidence = sampleEvidence(entries, skills, ignored);
    return {
      live: false, skills, loading: false, failed: null, reload: () => {}, seen: finder(evidence), evidence, reading: false, unread: null, readAgain: () => {},
      save: async (s) => {
        const was = skills.find((x) => same(x.name, s.name)), now = read().skills;
        const wantToLearn = s.wantToLearn ?? was?.wantToLearn ?? false;
        const next: Skill = { ...was, ...s, id: was?.id ?? `n${++n}`, name: was?.name ?? s.name, wantToLearn, level: wantToLearn ? undefined : s.level === undefined ? was?.level : s.level || undefined };
        write({ skills: (was ? now.map((x) => (x.id === was.id ? next : x)) : [...now, next]).sort((a, b) => a.name.localeCompare(b.name)) });
        return null;
      },
      remove: async (id) => { write({ skills: read().skills.filter((x) => x.id !== id) }); return null; },
      ignore: async (name) => { write({ ignored: [...read().ignored, name] }); return null; },
    };
  }, [skills, ignored, entries]);
}

export function useSkillData(): SkillData {
  const isLive = useLive();
  const live = useLiveSkills(isLive), sample = useSampleSkills();
  return isLive ? live : sample;
}

// ---- Strengths, and what they work on ----
export function useStrengths() {
  const isLive = useLive();
  const mine = useMade().strengths;
  const { data, setData, loading, error, reload } = useLoad(async () => (isLive ? (await api.get<{ strengths?: Strength[] }>('/strengths')).strengths ?? [] : []), String(isLive));
  return {
    list: isLive ? data ?? [] : mine, loading: isLive && loading && !data, failed: isLive && !data ? error : null, reload,
    save: async (s: StrengthDraft): Promise<string | null> => {
      if (!isLive) {
        const now = new Date().toISOString(), was = mine.find((x) => x.id === s.id);
        const one: Strength = { kind: 'strength', title: '', text: '', doing: '', skills: [], proof: [], createdAt: now, ...was, ...s, id: was?.id ?? `str${++n}`, updatedAt: now };
        write({ strengths: was ? mine.map((x) => (x.id === one.id ? one : x)) : [one, ...mine] });
        return null;
      }
      try {
        const { strength } = await api.post<{ strength: Strength }>('/strength', s);
        setData((all) => (all?.some((x) => x.id === strength.id) ? all.map((x) => (x.id === strength.id ? strength : x)) : [strength, ...(all ?? [])]));
        track('strength_saved', { kind: strength.kind, is_new: !s.id });
        return null;
      } catch (e) { return lineOf(e); }
    },
    remove: async (id: string): Promise<string | null> => {
      if (!isLive) { write({ strengths: mine.filter((x) => x.id !== id) }); return null; }
      try { await api.post('/strength-remove', { id }); setData((all) => (all ?? []).filter((x) => x.id !== id)); track('strength_removed'); return null; } catch (e) { return lineOf(e); }
    },
  };
}
