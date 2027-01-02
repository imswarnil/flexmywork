// What project-ideas.mjs takes and gives, for the app, which runs the same file for a guest.
export type ProjectIdea = { id: string; name: string; about: string; kind: 'work' | 'side' | 'open-source' | 'study' | 'freelance'; uses: string[]; learn: string[]; cards: string[]; why: { kind: 'job' | 'learning' | 'skill' | 'industry' | 'role'; text: string }[] };
export function suggest(from: { shown?: { name: string; count: number }[]; missing?: { name: string; from: string[] }[]; learning?: string[]; industries?: { name: string; from: string }[]; role?: string; skip?: string[]; projects?: string[]; aimed?: boolean; max?: number }): ProjectIdea[];
export function firstCards(idea: Pick<ProjectIdea, 'cards'>): { title: string; column: 'idea' | 'planned' }[];
