// What siteask.mjs takes and gives, for the app, whose try-it box runs the same file.
export type AskPage = object;
export type AskChat = { use?: string[]; answers?: { q: string; a: string }[] };
export type AskItem = { kind: string; text: string; title?: string; when?: string; date?: string; where?: string; with?: string; slug?: string };
export type AskAnswer = { kind: 'prepared' | 'quotes' | 'none'; items: AskItem[]; more: number };
export const USES: string[];
export function usable(page: AskPage, use?: string[]): object;
export function firstName(name: string): string;
export function answer(page: AskPage, chat: AskChat | null | undefined, question: string): AskAnswer;
export function suggest(page: AskPage, chat: AskChat | null | undefined, max?: number): string[];
