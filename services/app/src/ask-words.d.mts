// What ask-words.mjs takes and gives, for the app, which runs the same file for a guest.
type Said = { id: string; text: string; tags: string[]; project: string; projectId: string; company: string; skills?: string[]; kind: string; score: number };
type Narrow = { kind?: string; projectId?: string; from?: string; to?: string; includePrivate?: boolean };
export function wordScore(q: string, hay: string): number;
export function timeOf(q: string, today: string): { rest: string; from?: string; to?: string };
export function understand(question: string, history: { q: string; at?: string }[], today: string): { q: string; from?: string; to?: string; fresh: string[] };
export function closest<Q extends Said>(quotes: Q[], fresh: string[], meaning: boolean): Q[];
export function narrower(quotes: Said[], filter: Narrow, privateLeftOut: number): { label: string; filter: Narrow }[];
export function lead(found: { total: number; shown: number; privateLeftOut: number; from?: string; to?: string }): string;
