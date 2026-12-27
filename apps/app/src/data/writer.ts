// Help with writing (services/app/API.md, "Help with writing"; docs/writing.md). A person presses, a suggestion comes
// back, and they take it or not. Nothing is asked by itself, nothing is changed here, and a guest has none of it.
// What was suggested for a text is kept for this visit, so opening it again costs nothing.
import { useEffect, useSyncExternalStore } from 'react';

import { api } from '@/lib/api';
import { track } from '@/lib/analytics';
import { useLive } from '@/lib/session';

import type { Basis, Draft } from './journey';

export type Task = 'entry' | 'line' | 'project' | 'steps' | 'answer' | 'summary' | 'tailor' | 'roadmap' | 'review' | 'letter' | 'story' | 'cards';
export type How = 'clear' | 'short' | 'fix';
/** One thing said, and the entries it stands on. */
export type Said = { text: string; from: string[] };
type Answers = {
  entry: { text: string; same?: boolean }; line: { text: string; same?: boolean }; project: { text: string; same?: boolean }; summary: { text: string; same?: boolean };
  steps: { steps: string[] }; answer: { lines: { text: string; from: string[] }[]; leftOut: number };
  tailor: { summary: string; lines: { id: string; text: string }[]; add: { id: string; text: string }[] }; roadmap: { draft: Draft; basis: Basis };
  review: { lines: { text: string; from: string[] }[]; read: number; of: number }; letter: { text: string; from: string[] };
  story: { problem: Said | null; outcome: Said | null; learned: Said | null; did: Said[]; features: Said[]; ask: string[]; read: number; of: number };
  cards: { cards: { title: string; why: string; done: string; size: 'small' | 'medium' | 'large' | '' }[] };
};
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

const SEEN = 'fmw-writing-ok';
/** Did this person read, on this device, where their text goes? Asked once, before the first time. */
export const saidYes = () => { try { return localStorage.getItem(SEEN) === '1'; } catch { return false; } };
export const sayYes = () => { try { localStorage.setItem(SEEN, '1'); } catch { /* asked again next time */ } };
