// What the Skills page needs, whether the skills are a signed-in person's or the sample's.
import { LEVELS, type Level, type Skill, type SkillPatch } from '@/data/live';

/** What the log says about a skill: how many entries name it, and the month of the newest one. */
export type Seen = { count: number; last: string };
export type Source = {
  skills: Skill[]; loading?: boolean; failed?: string | null; reload?: () => void;
  save: (s: SkillPatch) => Promise<string | null>;
  remove: (id: string) => Promise<string | null>;
  seen: (name: string) => Seen;
  note: string;
};
export type { Level, Skill, SkillPatch };
export { LEVELS };
export const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
export const LEVEL_SAYS: Record<Level, string> = { beginner: 'You know the basics', intermediate: 'You work with it on your own', advanced: 'You solve the hard parts', expert: 'Others come to you for it' };
/** 1 to 4, or 0 when no level is set. */
export const rankOf = (s: Skill) => (s.level && !s.wantToLearn ? LEVELS.indexOf(s.level) + 1 : 0);
/** The person's own answer first, then what the log says. */
export const lastOf = (s: Skill, seen: Seen) => s.lastUsed || seen.last;
export const monthOf = (daysAgo: number) => { const d = new Date(Date.now() - daysAgo * 86_400_000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
export const thisMonth = () => monthOf(0);
