// Types for the app, which runs these same rules in the browser for a guest and in the resume editor.
export function propose(read: unknown, have?: unknown): unknown;
export function skillsIn(own: string[]): (text: string) => string[];
export function helpedIn(entry: { kind?: string; helped?: boolean; text: string }): boolean;
