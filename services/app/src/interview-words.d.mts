// What interview-words.mjs takes and gives, for the app, which runs the same file for a guest.
export type QuestionType = 'story' | 'about' | 'closing';
export type Question = { id: string; type: QuestionType; q: string; from: string; themeId?: string; skill?: string; backing: string[] };
export type Look = { words: number; own: boolean; team: boolean; result: boolean; number: boolean; questions: number; fillers: { word: string; times: number }[]; story: boolean; unsaid: string[]; work: string[] };
export type Read = { jobs: { title: string; org: string }[]; lines: { text: string; at: string; entryId: string }[] };
type Theme = { id: string; kind: string; title: string; ready: boolean; evidence: { entry: { id: string } }[] };
export const KINDS: string[];
export const LENGTHS: number[];
export function readResume(doc: unknown): Read;
export function ask(from: { job: { title: string; company: string }; themes?: Theme[]; resume?: Read; profile?: { targetRole?: string }; projects?: { name: string; entries?: string[] }[]; recent?: string[]; kind?: string; count?: number; seed?: string }): Question[];
export function again(question: Pick<Question, 'type'>, answer: string): string | null;
export function look(question: Pick<Question, 'type'>, answer: string, backing?: { id: string; text: string }[]): Look;
