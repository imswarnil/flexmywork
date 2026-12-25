// One list for everything we plan, build and ship. The roadmap shows it grouped by release; the
// changelog shows what shipped. `id` is what a vote is counted under (services/api/src/board.mjs): never reuse one. Later this comes from the board table (docs/architecture.md).
export type Kind = 'plan' | 'idea' | 'fix';
export type Item = { id: string; title: string; note: string; kind: Kind; state: 'building' | 'planned' | 'later'; release: string };
export const RELEASES = ['Launch, 1 January 2027', 'After launch', 'Later'];
export const items: Item[] = [
  { id: 'sign-in', title: 'Sign in', note: 'An account with email verification, so your log is yours alone.', kind: 'plan', state: 'building', release: RELEASES[0] },
  { id: 'work-log', title: 'The work log', note: 'Write a line a day. File it under a company and a project. Mark an entry private.', kind: 'plan', state: 'building', release: RELEASES[0] },
  { id: 'private-storage', title: 'Private storage for each person', note: 'Your entries and files are encrypted and kept in your own space.', kind: 'plan', state: 'building', release: RELEASES[0] },
  { id: 'ask-your-log', title: 'Ask your log', note: 'Ask a question, get an answer that shows the entries it came from.', kind: 'plan', state: 'planned', release: RELEASES[1] },
  { id: 'resume-for-each-job', title: 'A resume for each job', note: 'Paste a job description and get a resume built only from what you logged.', kind: 'plan', state: 'planned', release: RELEASES[1] },
  { id: 'leaderboard-bidding', title: 'Leaderboard and bidding', note: 'List a project from your log and bid for a place on the podium.', kind: 'plan', state: 'planned', release: RELEASES[1] },
  { id: 'public-profile', title: 'Public profile', note: 'One page at your own handle, with the projects and work you choose to show.', kind: 'plan', state: 'planned', release: RELEASES[1] },
  { id: 'documents', title: 'Documents', note: 'Offer letters, certificates and payslips in folders you can search.', kind: 'plan', state: 'later', release: RELEASES[2] },
  { id: 'learn-next', title: 'What to learn next', note: 'Goals and a roadmap to the role you want, from the gaps in your log.', kind: 'plan', state: 'later', release: RELEASES[2] },
  { id: 'github-entries', title: 'Entries from GitHub', note: 'Connect a repository and each push can become an entry.', kind: 'idea', state: 'later', release: RELEASES[2] },
  { id: 'claude-connector', title: 'Connector for Claude', note: 'Log your work and ask your log from inside Claude.', kind: 'plan', state: 'later', release: RELEASES[2] },
  { id: 'phone-apps', title: 'iPhone and Android apps', note: 'The same app on your phone, from the same code.', kind: 'plan', state: 'later', release: RELEASES[2] },
];
// What shipped, newest first.
export type Ship = { id: string; date: string; title: string; points: string[] };
export const shipped: Ship[] = [
  { id: 'notes-and-pages', date: '2026-12-25', title: 'Blog, contact, leaderboard preview, roadmap', points: ['A blog with notes from the build, and an RSS feed.', 'A contact page, privacy and terms.', 'A first look at the leaderboard, and this roadmap and changelog.', 'A short animation that explains the idea.'] },
  { id: 'email-choices', date: '2026-12-24', title: 'Email choices', points: ['Pick which emails you get, or unsubscribe in one click.', 'A welcome email when you join the list.'] },
  { id: 'waitlist', date: '2026-12-23', title: 'The site and the waitlist', points: ['Join the list for the launch on 1 January 2027.', 'Leave a note on the wall, and try the typing game.', 'The code is open source.'] },
];
