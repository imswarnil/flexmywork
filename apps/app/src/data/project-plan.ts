// The plan of a project (its cards, from idea to done) and the ideas for a new one, for a signed-in person and, in memory, for a
// guest. The ideas of both come from the same rules (services/app/src/project-ideas.mjs); no model is asked.
import { useMemo } from 'react';

import { track } from '@/lib/analytics';
import { api } from '@/lib/api';
import { useLive } from '@/lib/session';

import { firstCards, suggest, type ProjectIdea } from '../../../../services/app/src/project-ideas.mjs';
import { wholeProject, type Project, type ProjectDraft } from './live';
import { useMore, type Watch } from './more';
import { sampleUrl, useWorkData } from './next';
import { ENTRIES, LOG_SKILLS, PERSON } from './sample';
import { sampleIdeas, sampleUpskill } from './sample-upskill';
import { useWork } from './work';

export const COLUMNS = ['idea', 'planned', 'building', 'done'] as const;
export type Column = (typeof COLUMNS)[number];
export const COLUMN_NAME: Record<Column, string> = { idea: 'Idea', planned: 'Planned', building: 'Building', done: 'Done' };
export const SIZES = ['small', 'medium', 'large'] as const;
export type Size = (typeof SIZES)[number];
export type TaskPicture = { fileId: string; caption: string; url: string };
export type Task = { id: string; projectId: string; title: string; problem: string; note: string; column: Column; order: number; size: Size | ''; due: string; pictures: TaskPicture[]; entryIds: string[]; doneAt: string; createdAt: string; updatedAt: string };
export type TaskDraft = { projectId: string; id?: string } & Partial<Pick<Task, 'title' | 'problem' | 'note' | 'column' | 'order' | 'size' | 'due' | 'entryIds'>> & { pictures?: { fileId: string; caption: string }[] };
export type { ProjectIdea };
export type Ideas = { ideas: ProjectIdea[]; basis: { entries: number; skills: number; jobs: number }; hidden: number };

/** What an idea is for: a company they want to work at (`watch` is its id) or another role than their own. Empty: their own work. */
export type Aim = { watch?: string; role?: string };
const aimed = (aim: Aim = {}) => { const q = new URLSearchParams(Object.entries(aim).filter(([, v]) => !!v) as [string, string][]).toString(); return q ? `?${q}` : ''; };

export interface ProjectPlan {
  tasks(projectId: string): Promise<Task[]>;
  save(task: TaskDraft): Promise<Task>;
  remove(projectId: string, id: string): Promise<void>;
  /** All of them, or only what one dream company or another role asks for. */
  ideas(aim?: Aim): Promise<Ideas>;
  hide(id: string): Promise<void>;
  showHidden(): Promise<void>;
  /** Makes the project with its first cards, and answers its id. */
  start(idea: ProjectIdea, aim?: Aim): Promise<string>;
}

const sorted = (all: Task[]) => [...all].sort((a, b) => COLUMNS.indexOf(a.column) - COLUMNS.indexOf(b.column) || a.order - b.order || a.id.localeCompare(b.id));
export const inColumn = (all: Task[], column: Column) => sorted(all).filter((t) => t.column === column);
/** The place just before the card `beforeId` in its column, or at the end. */
export function orderFor(all: Task[], column: Column, movedId: string, beforeId?: string): number {
  const list = inColumn(all, column).filter((t) => t.id !== movedId), at = beforeId ? list.findIndex((t) => t.id === beforeId) : -1;
  if (at < 0) return (list.at(-1)?.order ?? 0) + 1;
  return at === 0 ? list[0].order - 1 : (list[at - 1].order + list[at].order) / 2;
}

const live = (merge: (p: Project) => void): ProjectPlan => ({
  tasks: async (projectId) => (await api.get<{ tasks?: Task[] }>(`/tasks?projectId=${encodeURIComponent(projectId)}`)).tasks ?? [],
  save: async (task) => (await api.post<{ task: Task }>('/task', task)).task,
  remove: async (projectId, id) => { await api.post('/task-remove', { projectId, id }); },
  ideas: async (aim) => { const out = await api.get<Partial<Ideas>>(`/project-ideas${aimed(aim)}`); return { ideas: out.ideas ?? [], basis: out.basis ?? { entries: 0, skills: 0, jobs: 0 }, hidden: out.hidden ?? 0 }; },
  hide: async (id) => { await api.post('/project-idea-hide', { id }); },
  showHidden: async () => { await api.post('/project-idea-hide', { all: true }); },
  start: async (idea, aim = {}) => { const { project } = await api.post<{ project: Project }>('/project-idea-start', { id: idea.id, ...aim }); merge(wholeProject(project)); return project.id; },
});

// ---- The same for a guest. The project and the cards are made up, like everyone in sample.ts. ----
const day = (ahead: number) => new Date(Date.now() + ahead * 86400000).toISOString().slice(0, 10);
const blank = { problem: '', note: '', size: '' as const, due: '', pictures: [], entryIds: [], doneAt: '', createdAt: '', updatedAt: '' };
const shot = (fileId: string, caption: string): TaskPicture => ({ fileId, caption, url: sampleUrl(fileId) ?? '' });
function makeCards(): Task[] {
  const of = (projectId: string, list: (Partial<Task> & { title: string; column: Column })[]) => list.map((t, i): Task => ({ ...blank, ...t, id: `${projectId}-t${i}`, projectId, order: i + 1 }));
  return [
    ...of('p-postgres-16-migration', [
      { title: 'A checksum for every table', column: 'done', size: 'large', doneAt: day(-20), pictures: [shot('s-cover-20', 'Rows checked against rows copied')], problem: 'Nobody could say for sure that a copy was complete' },
      { title: 'Backfill in small batches that can be stopped', column: 'done', size: 'medium', doneAt: day(-12) },
      { title: 'A page that shows every check', column: 'building', size: 'large', due: day(6), note: 'One line for each table: rows copied, rows checked, when. The support team asked for it.', pictures: [shot('s-cover-0', 'The order of the move')] },
      { title: 'Practise the way back with the team', column: 'planned', size: 'small', due: day(3), problem: 'Only one person has ever done it' },
      { title: 'Remove the copy scripts', column: 'planned', size: 'small' },
      { title: 'Write up what we would do differently', column: 'idea' },
    ]),
    ...of('p-pagewatch', [
      { title: 'Alerts by webhook', column: 'done', size: 'medium', doneAt: day(-30) },
      { title: 'A plugin for custom checks', column: 'building', size: 'large', problem: 'People ask for checks we do not have' },
      { title: 'A page that says how to help', column: 'planned', size: 'small' },
      { title: 'Show the last 90 days', column: 'idea' },
    ]),
  ];
}
type Kept = { cards: Task[]; hidden: string[]; started: string[]; n: number };
let kept: Kept | null = null;
const memory = () => (kept ??= { cards: makeCards(), hidden: [], started: [], n: 0 });

const sample = (projects: Project[], industries: { name: string; from: string }[], interests: string[], saveProject: (p: ProjectDraft) => Promise<Project | string>, watches: () => Promise<Watch[]>): ProjectPlan => {
  const m = memory();
  return {
    tasks: async (projectId) => sorted(m.cards.filter((t) => t.projectId === projectId)),
    save: async (t) => {
      const was = m.cards.find((x) => x.id === t.id), column = t.column ?? was?.column ?? 'idea', now = new Date().toISOString();
      const given = Object.fromEntries(Object.entries(t).filter(([, v]) => v !== undefined)) as Partial<Task>;
      const one: Task = { ...blank, title: '', createdAt: now, ...was, ...given, id: was?.id ?? `t-${++m.n}`, projectId: t.projectId, column, order: t.order ?? (was?.column === column ? was.order : orderFor(m.cards.filter((x) => x.projectId === t.projectId), column, t.id ?? '')),
        pictures: (t.pictures ?? was?.pictures ?? []).map((p) => shot(p.fileId, p.caption)), doneAt: column === 'done' ? was?.doneAt || now : '', updatedAt: now };
      m.cards = was ? m.cards.map((x) => (x.id === one.id ? one : x)) : [...m.cards, one];
      return one;
    },
    remove: async (_, id) => { m.cards = m.cards.filter((x) => x.id !== id); },
    ideas: async (aim) => {
      const at = aim?.watch ? (await watches()).find((w) => w.id === aim.watch) : undefined, role = at?.titles[0] ?? aim?.role;
      const shown = Object.entries(LOG_SKILLS).map(([name, tags]) => ({ name, count: ENTRIES.filter((e) => e.tags.some((t) => tags.includes(t))).length })).filter((s) => s.count);
      const missing = at ? [...new Set(at.findings.flatMap((f) => f.missing ?? []))].map((name) => ({ name, from: [`${at.titles[0]}, ${at.company}`] })) : aim?.role ? [] : sampleIdeas().ideas.map((i) => ({ name: i.name, from: i.reasons.map((r) => r.label) })).filter((i) => i.from.length);
      const ideas = suggest({ shown, missing, learning: sampleUpskill().filter((u) => u.kind === 'skill' && u.status !== 'done').map((u) => u.name), industries: [...industries, ...interests.map((name) => ({ name, from: '' }))], role: role ?? PERSON.goal, aimed: role !== undefined, skip: [...m.hidden, ...m.started], projects: projects.map((p) => p.name) });
      return { ideas, basis: { entries: ENTRIES.length, skills: shown.length, jobs: 5 }, hidden: m.hidden.length };
    },
    hide: async (id) => { m.hidden = [...m.hidden, id]; },
    showHidden: async () => { m.hidden = []; },
    start: async (idea) => {
      const made = await saveProject({ name: idea.name, summary: idea.about, kind: idea.kind, status: 'idea', tech: idea.uses });
      if (typeof made === 'string') throw new Error(made);
      m.cards = [...m.cards, ...firstCards(idea).map((c, i): Task => ({ ...blank, ...c, id: `t-${++m.n}`, projectId: made.id, order: i + 1 }))];
      m.started = [...m.started, idea.id];
      return made.id;
    },
  };
};

export function useProjectPlan(interests: string[] = []): ProjectPlan {
  const isLive = useLive(), more = useMore(), { merge } = useWork(), work = useWorkData(), wants = interests.join('|');
  return useMemo(() => {
    const plan = isLive ? live((p) => merge([], [], [p])) : sample(work.projects, work.companies.filter((c) => c.industry).map((c) => ({ name: c.industry, from: c.name })), wants.split('|').filter(Boolean), work.saveProject, async () => (await more.watches()).watches);
    return {
      ...plan,
      save: async (t) => { const out = await plan.save(t); if (t.id && t.column && Object.keys(t).length <= 4) track('project_card_moved', { column: t.column }); else track('project_card_saved', { is_new: !t.id }); return out; },
      hide: async (id) => { await plan.hide(id); track('project_idea', { action: 'hidden' }); },
      start: async (idea, aim) => { const id = await plan.start(idea, aim); track('project_idea', { action: 'started' }); return id; },
    };
  }, [isLive, more, merge, work.projects, work.companies, work.saveProject, wants]);
}
