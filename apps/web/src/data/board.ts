// One list for everything we plan, build and ship. This is the starting content: once the roadmap is
// saved in the admin console, the pages show that instead (GET /api/board). The roadmap shows it grouped by release; the
// changelog shows what shipped. `id` is what a vote is counted under (services/api/src/board.mjs): never reuse one. Later this comes from the board table (docs/architecture.md).
export type Kind = 'plan' | 'idea' | 'fix';
// Optional parts (services/DATA.md, section 4). Drawn by lib/board-view.ts when the saved board has them.
export type Extra = {
  status?: 'idea' | 'planned' | 'building' | 'testing' | 'done'; start?: string; due?: string; doneAt?: string;
  tags?: string[]; cover?: string; video?: string; details?: string;
};
export type Item = { id: string; title: string; note: string; kind: Kind; state: 'building' | 'planned' | 'later'; release: string } & Extra;
export const RELEASES = ['Launch, 1 January 2027', 'After launch', 'Later'];
export const items: Item[] = [
  { id: 'work-log', title: 'The work log, with sign in', note: 'Write a line a day. Your log is yours alone.', kind: 'plan', state: 'building', release: RELEASES[0] },
  { id: 'resume-from-log', title: 'A resume from your log', note: 'Built only from what you logged.', kind: 'plan', state: 'planned', release: RELEASES[1] },
];
// What shipped, newest first.
export type Ship = { id: string; date: string; title: string; points: string[]; tags?: string[]; cover?: string; video?: string; fromCard?: string; pictures?: { url: string; alt?: string }[] };
export const shipped: Ship[] = [
  { id: 'waitlist', date: '2026-12-25', title: 'The site and the waitlist', points: ['Join the list for the launch on 1 January 2027.', 'Leave a note in the guestbook, vote on the roadmap, and try the typing game.', 'The code is open source.'] },
];
