// What the pieces of the Skills page share: which group a skill is in, how its evidence reads, and the order.
import type { Skill, SkillPatch } from '@/data/live';
import { guessGroup, wayOf, wayRank, type SkillGroup } from '@/data/skill-groups';
import { logoOf } from '@/data/skill-list';
import type { Line, Seen, SkillData } from '@/data/skills';

export type { Line, Seen, Skill, SkillData, SkillPatch };
/** The person's own choice, else our guess from the name. */
export const groupOf = (s: Skill): SkillGroup => s.group || guessGroup(s.name, !!logoOf(s.name));
export const entriesText = (n: number) => `${n} ${n === 1 ? 'entry' : 'entries'}`;
/** When it was last used: what the log shows, else a month the person gave before we worked it out. */
export const lastOf = (s: Skill, seen: Seen) => { const day = seen.last || s.lastUsed || ''; return day; };
/** Best known first, then what the log shows most, then by name. */
export const byStrength = (data: SkillData) => (a: Skill, b: Skill) => wayRank(wayOf(b)) - wayRank(wayOf(a)) || data.seen(b).count - data.seen(a).count || a.name.localeCompare(b.name);
/** Three bars for the three steps, for a small picture of how well. */
export const STEPS = [1, 2, 3] as const;
