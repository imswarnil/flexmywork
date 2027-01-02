// The stops of the product tour, in the order a person meets them. `spot` is the thing on the page that is lit up (data-tour="…"); when it
// is not there, such as on an empty page, the page's own line in the menu is. Words: what it does for them, in a sentence or two.
export type Stop = { href: string; spot: string; title: string; words: string };
export const STOPS: readonly Stop[] = [
  { href: '/log', spot: 'compose', title: 'One line a day is enough', words: 'Write what you worked on, what you learned, or what was hard. We finish the words you have used before, and pick out the skills for you to confirm.' },
  { href: '/log', spot: 'entry', title: 'Press an entry to change it', words: 'It opens right where it is, and saves as you leave it. Flexa can make the words clearer, and one press puts yours back.' },
  { href: '/companies', spot: 'companies', title: 'Your work files itself', words: 'Entries go to the place you work now, so each company, project and skill shows what you did there, on one line of time.' },
  { href: '/discover', spot: 'discover', title: 'Jobs that fit what you do', words: 'Say the role and the place. We look through the job lists and hold each opening against your log, so you see what you have already shown.' },
  { href: '/next', spot: 'next', title: 'Your next job, in one place', words: 'What to do next, every application, your resumes, and a resume tailored to one job, made from what you really did.' },
  { href: '/connect', spot: 'connect', title: 'Use it from your assistant', words: 'Claude, ChatGPT, Codex, Gemini or your editor can write to your log and work from it. Nothing is connected until you do it, and you choose what they may see.' },
];

export type Box = { x: number; y: number; w: number; h: number };
/** The part of a thing that can be seen, with a little air around it. */
export function seen(r: Box, win: { w: number; h: number }, air = 8): Box | null {
  const x = Math.max(4, r.x - air), y = Math.max(4, r.y - air), right = Math.min(win.w - 4, r.x + r.w + air), low = Math.min(win.h - 4, r.y + r.h + air);
  return right - x > 12 && low - y > 12 ? { x, y, w: right - x, h: low - y } : null;
}
/** Where the card goes: under the light, over it, beside it, or along the bottom when there is no room anywhere. */
export function placed(light: Box | null, card: { w: number; h: number }, win: { w: number; h: number }, gap = 14): { x: number; y: number } {
  const fit = (x: number) => Math.round(Math.max(12, Math.min(x, win.w - card.w - 12)));
  if (!light) return { x: fit((win.w - card.w) / 2), y: Math.round(Math.max(12, (win.h - card.h) / 2)) };
  if (light.y + light.h + gap + card.h + 12 <= win.h) return { x: fit(light.x), y: Math.round(light.y + light.h + gap) };
  if (light.y - gap - card.h >= 12) return { x: fit(light.x), y: Math.round(light.y - gap - card.h) };
  const y = Math.round(Math.max(12, Math.min(light.y, win.h - card.h - 12)));
  if (light.x + light.w + gap + card.w + 12 <= win.w) return { x: light.x + light.w + gap, y };
  if (light.x - gap - card.w >= 12) return { x: light.x - gap - card.w, y };
  return { x: fit(win.w), y: Math.round(win.h - card.h - 12) };
}
