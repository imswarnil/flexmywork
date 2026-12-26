// What a person has answered so far while starting a new resume (journey.tsx). Kept for this tab only, so
// that going back, reloading, or bringing in an old resume first does not lose it.
import { useSyncExternalStore } from 'react';

import { arranged, blankDoc, designFor, docFromLog, type Design, type Doc, type Paper, type Source, type ThemeId } from '@/data/resume-doc';
import { COLUMN_PLANS, planOf, stageFrom, suited, type Choices } from '@/data/resume-layout';
import { FIELDS, STAGES, THEME_IDS, themeOf } from '@/data/resume-templates';

import { exampleFor } from './examples';
import type { Resumes } from './use-resumes';

export const STEPS = [{ id: 'about', label: 'What it is for' }, { id: 'columns', label: 'Columns' }, { id: 'length', label: 'Length' }, { id: 'template', label: 'Template' }, { id: 'fill', label: 'What goes in' }] as const;
export type Step = (typeof STEPS)[number]['id'];
export const stepOf = (v: unknown): Step | null => STEPS.find((s) => s.id === v)?.id ?? null;
export type Fill = 'log' | 'upload' | 'empty';
/** `theme` is null until one was picked: then it is the closest one to the answers. `away`: gone to bring in an old resume. */
export type Fresh = Choices & { theme: ThemeId | null; fill: Fill | null; away?: boolean };

const KEY = 'fmw-new-resume', NEW: Fresh = { field: null, stage: null, columns: 'one', pages: 1, theme: null, fill: null };
/** What was kept, with anything we do not know put back to its default. */
function read(): Fresh {
  try {
    const x = JSON.parse(globalThis.sessionStorage?.getItem(KEY) ?? 'null') as Partial<Fresh> | null;
    if (!x || typeof x !== 'object') return NEW;
    return { field: FIELDS.find((f) => f.id === x.field)?.id ?? null, stage: STAGES.find((s) => s.id === x.stage)?.id ?? null, columns: COLUMN_PLANS.find((p) => p === x.columns) ?? 'one', pages: x.pages === 0 || x.pages === 2 ? x.pages : 1, theme: THEME_IDS.find((t) => t === x.theme) ?? null, fill: x.fill === 'log' || x.fill === 'upload' || x.fill === 'empty' ? x.fill : null, ...(x.away === true && { away: true }) };
  } catch { return NEW; }
}
let now: Fresh | null = null;
const listeners = new Set<() => void>();
const get = () => (now ??= read());
export function answer(part: Partial<Fresh>) {
  now = { ...get(), ...part };
  try { globalThis.sessionStorage?.setItem(KEY, JSON.stringify(now)); } catch { /* kept until the page is closed */ }
  listeners.forEach((fn) => fn());
}
export function forget() { now = NEW; try { globalThis.sessionStorage?.removeItem(KEY); } catch { /* nothing was kept */ } listeners.forEach((fn) => fn()); }
export const useFresh = () => useSyncExternalStore((fn) => { listeners.add(fn); return () => { listeners.delete(fn); }; }, get, () => NEW);

/** The answers to begin with: the stage read from the person's own jobs, one plain column, and the length that usually goes with it. */
export function suggested(source: Source): Pick<Fresh, 'stage' | 'columns' | 'pages'> {
  const stage = source.companies.length ? stageFrom(source.companies.map((c) => c.start), new Date().getFullYear()) : 'start';
  return { stage, columns: 'one', pages: stage === 'senior' ? 2 : 1 };
}
/** Begins again. With a template, its own columns and length are the answers to those questions. */
export function begin(source: Source, theme: ThemeId | null = null) {
  const t = theme && themeOf(theme);
  now = { ...NEW, ...suggested(source), ...(t && { theme, columns: planOf(t), pages: t.pages }) };
  answer({});
}
export const themeFor = (f: Fresh): ThemeId => f.theme ?? suited(f).all[0].t.id;
/** A template with the answers on top of it. What the template would do anyway is not written down. */
export function designOf(f: Fresh, theme: ThemeId, paper: Paper): Design {
  const t = themeOf(theme);
  return { ...designFor(theme), paper, ...(planOf(t) !== f.columns && { columns: f.columns }), ...(t.pages !== f.pages && { pages: f.pages }) };
}

/** Whether there is enough saved to fill a resume with. */
export const isRich = (source: Source) => source.companies.length > 0 && source.entries.length + source.companies.length > 1;
export const paperOf = (r: Resumes): Paper => r.state.list[0]?.design.paper ?? 'a4';
/** The resume templates are shown with: the person's own work when there is enough of it, else a made-up person's. */
export function showWith(live: boolean, source: Source, paper: Paper): { own: boolean; docFor: (id: ThemeId) => Doc } {
  const doc = live && isRich(source) ? docFromLog(source, 'wove', 'My resume', 4, paper) : null;
  return { own: !!doc, docFor: (id) => (doc ? { ...doc, sections: arranged(doc.sections, id) } : exampleFor(id)) };
}
/** The new resume. */
export function madeFrom(f: Fresh, source: Source, paper: Paper): Doc {
  const theme = themeFor(f), doc = f.fill !== 'empty' && isRich(source) ? docFromLog(source, theme, 'My resume', 4, paper) : blankDoc(source, theme, 'My resume', paper);
  return { ...doc, design: designOf(f, theme, paper) };
}
