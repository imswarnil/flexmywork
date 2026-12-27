// Practice interviews (services/app/API.md, "Practice interviews"). `live` is a signed-in person's own. `makeSample()` is the
// same thing on the made-up person, in this tab's memory: nothing is sent. What is asked and what is said about an answer is
// worked out by the same file in both (services/app/src/interview-words.mjs).
import { api } from '@/lib/api';

import { again, ask, look, readResume, type Look, type Question } from '../../../../services/app/src/interview-words.mjs';

import type { More } from './more';
import { fromWire, type WireEntry } from './repo';
import { ENTRIES, type Entry } from './sample';

export type InterviewKind = 'mixed' | 'technical' | 'about';
export type Answer = { text: string; /** What was asked after it, or ''. */ again: string; more: string; at: string };
export type Asked = Question & { answer: Answer | null; look: Look | null };
export type InterviewMeta = { id: string; job: { id: string; title: string; company: string }; resume: { id: string; name: string } | null; kind: InterviewKind; count: number; createdAt: string; /** The day it is deleted. */ goesAt: string };
export type Interview = InterviewMeta & { questions: Asked[]; /** The entries behind the questions, as they are today. */ entries: Entry[] };
export type Setup = { jobId: string; /** '' for none. */ resumeId: string; kind: InterviewKind; count: number };
type Wire = Omit<Interview, 'entries'> & { entries: WireEntry[] };

export interface Interviews {
  list(): Promise<InterviewMeta[]>;
  /** The resumes to pick from, the one changed last first. */
  resumes(): Promise<{ id: string; name: string }[]>;
  open(id: string): Promise<Interview>;
  start(how: Setup): Promise<Interview>;
  /** `text` answers the question, `more` what was asked after it. */
  answer(id: string, question: string, said: { text: string } | { more: string }): Promise<Asked>;
  remove(id: string): Promise<void>;
}

const read = (w: Wire): Interview => ({ ...w, entries: w.entries.map(fromWire) });
export const liveInterviews: Interviews = {
  list: async () => (await api.get<{ interviews?: InterviewMeta[] }>('/interviews')).interviews ?? [],
  resumes: async () => (await api.get<{ resumes?: { id: string; name: string }[] }>('/resumes')).resumes ?? [],
  open: async (id) => read((await api.get<{ interview: Wire }>(`/interview?id=${encodeURIComponent(id)}`)).interview),
  start: async (how) => read((await api.post<{ interview: Wire }>('/interview-start', how)).interview),
  answer: async (id, question, said) => (await api.post<{ question: Asked }>('/interview-answer', { id, question, ...said })).question,
  remove: async (id) => { await api.post('/interview-remove', { id }); },
};

const GONE = 'That practice interview is no longer here.', KEPT = 10, DAYS = 30;
export function makeSample(more: More, docs: () => { id: string; name: string }[]): Interviews {
  let kept: Interview[] = [], n = 0;
  const sure = (id: string) => { const one = kept.find((x) => x.id === id); if (!one) throw new Error(GONE); return one; };
  const turn = (q: Asked, answer: Answer): Asked => ({ ...q, answer, look: look(q, [answer.text, answer.more].filter(Boolean).join('\n'), ENTRIES.filter((e) => q.backing.includes(e.id))) });
  return {
    list: async () => kept,
    resumes: async () => docs().map(({ id, name }) => ({ id, name })),
    open: async (id) => sure(id),
    start: async ({ jobId, resumeId, kind, count }) => {
      const { job, themes } = await more.prepare(jobId), doc = docs().find((d) => d.id === resumeId), at = new Date().toISOString(), id = `practice-${++n}-${Date.now()}`;
      const names = [...new Set(ENTRIES.map((e) => e.project).filter((p): p is string => !!p))];
      const projects = names.map((name) => ({ name, entries: ENTRIES.filter((e) => e.project === name).slice(0, 3).map((e) => e.id) }));
      const questions = ask({ job, themes, resume: doc ? readResume(doc) : undefined, projects, recent: ENTRIES.filter((e) => e.kind === 'shipped').slice(0, 3).map((e) => e.id), kind, count, seed: id });
      const one: Interview = { id, job: { id: job.id, title: job.title, company: job.company }, resume: doc ? { id: doc.id, name: doc.name } : null, kind, count: questions.length, createdAt: at, goesAt: new Date(Date.now() + DAYS * 86400000).toISOString(),
        questions: questions.map((q) => ({ ...q, answer: null, look: null })), entries: ENTRIES.filter((e) => questions.some((q) => q.backing.includes(e.id))) };
      kept = [one, ...kept].slice(0, KEPT);
      return one;
    },
    answer: async (id, question, said) => {
      const one = sure(id), q = one.questions.find((x) => x.id === question), at = new Date().toISOString();
      if (!q) throw new Error(GONE);
      const next = turn(q, 'more' in said && q.answer ? { ...q.answer, more: said.more, at } : 'text' in said ? { text: said.text, again: again(q, said.text) ?? '', more: '', at } : { text: '', again: '', more: '', at });
      kept = kept.map((x) => (x.id === id ? { ...x, questions: x.questions.map((y) => (y.id === question ? next : y)) } : x));
      return next;
    },
    remove: async (id) => { kept = kept.filter((x) => x.id !== id); },
  };
}
