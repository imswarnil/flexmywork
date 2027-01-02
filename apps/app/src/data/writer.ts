// Help with writing (services/app/API.md, "Help with writing"; docs/writing.md). A person presses, a suggestion comes
// back, and they take it or not. What is asked by itself is how a sentence could go on while they write, a few times for an entry at
// most, only when that is on (`asIWrite`) and never for more than half of a month (`roomAlone`). A guest has none of it.
// What was suggested for a text is kept for this visit, so opening it again costs nothing.
import { useEffect, useSyncExternalStore } from 'react';

import { api } from '@/lib/api';
import { track } from '@/lib/analytics';
import { useLive } from '@/lib/session';

import type { Proposal } from './import-api';
import type { Basis, Draft } from './journey';

export type Task = 'finish' | 'resume' | 'entry' | 'line' | 'project' | 'steps' | 'answer' | 'summary' | 'tailor' | 'roadmap' | 'review' | 'letter' | 'story' | 'cards' | 'questions' | 'ideas' | 'group' | 'goal';
export type How = 'clear' | 'short' | 'fix';
/** One thing said, and the entries it stands on. */
export type Said = { text: string; from: string[] };
type Answers = {
  finish: { ends: string[] }; resume: { proposal: Proposal };
  entry: { text: string; same?: boolean }; line: { text: string; same?: boolean }; project: { text: string; same?: boolean }; summary: { text: string; same?: boolean };
  steps: { steps: string[] }; answer: { lines: { text: string; from: string[] }[]; leftOut: number };
  tailor: { summary: string; lines: { id: string; text: string }[]; add: { id: string; text: string }[] }; roadmap: { draft: Draft; basis: Basis };
  review: { lines: { text: string; from: string[] }[]; read: number; of: number }; letter: { text: string; from: string[] };
  story: { problem: Said | null; outcome: Said | null; learned: Said | null; did: Said[]; features: Said[]; ask: string[]; read: number; of: number };
  cards: { cards: { title: string; why: string; done: string; size: 'small' | 'medium' | 'large' | '' }[] };
  questions: { questions: { q: string; why: string; tip: string; from: string[] }[] }; ideas: { ideas: LogIdea[] }; group: { projects: Group[]; read: number; of: number };
  goal: { title: string; why: string; steps: string[] };
};
/** A project that could be next. `from` are the entries it grew out of. */
export type LogIdea = { name: string; about: string; why: string; uses: string[]; first: string[]; from: string[] };
/** Entries that belong together: `projectId` is '' for a project that is not there yet. */
export type Group = { name: string; about: string; projectId: string; companyId: string; entries: { id: string; date: string; text: string }[] };
export type Given<T extends Task> = Answers[T] & { credits: number; left: number };
type State = { on: boolean; left: number; max: number; costs: Partial<Record<Task, number>> };

const OFF: State = { on: false, left: 0, max: 0, costs: {} };
let state = OFF, asked = false;
const watchers = new Set<() => void>();
const set = (next: State) => { state = next; watchers.forEach((f) => f()); };
const watch = (f: () => void) => { watchers.add(f); return () => { watchers.delete(f); }; };

/** Whether there is help with writing here, and what is left of it this month. Buttons show only when `on`. */
export function useWriter(): State {
  const live = useLive(), now = useSyncExternalStore(watch, () => state, () => OFF);
  useEffect(() => {
    if (!live || asked) return;
    asked = true;
    api.get<State>('/writer').then((s) => set({ ...OFF, ...s }), () => { asked = false; });
  }, [live]);
  return live ? now : OFF;
}

/** After another call used credits too: what is left now. */
export const spent = (left?: number) => { if (typeof left === 'number') set({ ...state, left }); };

const kept = new Map<string, unknown>();
export async function write<T extends Task>(task: T, body: object): Promise<Given<T>> {
  const key = JSON.stringify([task, body]), had = kept.get(key) as Given<T> | undefined;
  if (had) return { ...had, credits: 0, left: state.left };
  track('writing_asked', { task });
  const out = await api.post<Given<T>>('/write', { task, ...body });
  if (kept.size > 60) kept.clear();
  kept.set(key, out);
  set({ ...state, left: out.left });
  return out;
}

const AS_I_WRITE = 'fmw-finish';
/** Should suggestions come by themselves while somebody writes? Their own choice first; without one, only where the plan has room for it. */
export const asIWrite = () => wantsAlone(state, saidYes());
/** The same from what a component holds, so that it is worked out again when one of them changes. */
export const wantsAlone = ({ on, max }: Pick<State, 'on' | 'max'>, yes: boolean) => { try { const v = localStorage.getItem(AS_I_WRITE); return on && yes && (v === null ? max >= 200 : v === '1'); } catch { return false; } };
/** The same for reading a resume closely, which takes many credits at once: on a small plan that always waits for a press. */
export const readsAlone = () => asIWrite() && state.max >= 200;
/** How often in one entry: once on a small plan, a few times on a larger one. */
export const oftenAlone = () => (state.max >= 200 ? 3 : 1);

const ALONE = 'fmw-finish-used';
const alone = () => { const month = new Date().toISOString().slice(0, 7); try { const [m, n] = (localStorage.getItem(ALONE) ?? '').split(' '); return { month, n: m === month ? Number(n) || 0 : 0 }; } catch { return { month, n: 0 }; } };
/** What comes by itself never takes more than half of a month's credits on this device: the rest is for what somebody asks for. */
export const roomAlone = () => alone().n < state.max / 2 && state.left > 0;
export const usedAlone = (credits: number) => { const a = alone(); try { localStorage.setItem(ALONE, `${a.month} ${a.n + credits}`); } catch { /* counted on the server all the same */ } };
export const setAsIWrite = (on: boolean) => { try { localStorage.setItem(AS_I_WRITE, on ? '1' : '0'); } catch { /* for this visit only */ } };

const WORDS = 'fmw-ask-words';
/** Should a chat with the log also answer in words? Yes, once the person has read where their text goes, until they switch it off. */
export const askWords = () => { try { return state.on && saidYes() && localStorage.getItem(WORDS) !== '0'; } catch { return false; } };
export const setAskWords = (on: boolean) => { try { localStorage.setItem(WORDS, on ? '1' : '0'); } catch { /* it is asked for again next time */ } };

const SEEN = 'fmw-writing-ok';
/** Did this person read, on this device, where their text goes? Asked once, before the first time. */
export const saidYes = () => { try { return localStorage.getItem(SEEN) === '1'; } catch { return false; } };
export const sayYes = () => { try { localStorage.setItem(SEEN, '1'); } catch { /* asked again next time */ } };
