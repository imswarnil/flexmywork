// Types for the app, which makes the same proposal in the browser for a guest.
type Step = { text: string; note?: string; phase: number; due: string; measure?: { by: string; need: number; of?: string } };
export const HOURS_A_SKILL: number;
export function propose(facts: { situation: string; role: string; targetRole?: string; jobs?: number; missing?: { name: string; where: string[] }[]; have?: { name: string; where: string[] }[]; chosen?: string[]; hours?: number; now: string; target?: string; company?: string; posting?: boolean }):
  { draft: { title: string; situation: string; role: string; hours: number; target: string; phases: string[]; steps: Step[]; skills: string[] }; learn: { name: string; where: string[] }[] };
