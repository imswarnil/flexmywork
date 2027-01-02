// The plain facts about Flexmywork, kept in one place. The homepage questions (Faq.astro), their FAQPage
// data, the Organization and SoftwareApplication data (Base.astro) and the two files for AI assistants
// (pages/llms.txt.ts, pages/llms-full.txt.ts) are all built from this file, so they cannot drift apart.
import { FIRST, LIVE, STATUS } from './launch';
import { OPEN, PRICE_LINE } from './pricing';
export { STATUS };

export const ABOUT = 'Flexmywork is a work log. You write down what you really did, a line a day. It reads your log as its memory of you, builds resumes from it and finds jobs that fit it. It never invents.';
export const WHO = 'Anyone with a job who has to describe their work later: in a resume, a performance review, a promotion case or an interview.';
export const PRICING = `Free for the whole work log, with export. Two paid plans, Plus and Pro, raise the limits on resumes, space, companies followed and pages read. ${PRICE_LINE}${OPEN ? '' : ' They are not on sale yet: they open after launch.'} The code is open source and free to host yourself.`;
export const REPO = 'https://github.com/imswarnil/flexmywork';
export const EMAIL = 'admin@flexmywork.com';

export const faqs: { q: string; a: string }[] = [
  { q: 'What is Flexmywork?', a: 'Flexmywork is a work log. You write down what you worked on, what you learned and what was hard, about a line a day. When you need a resume, notes for a review or your next job, it is built from that log instead of from memory.' },
  { q: 'Who is it for?', a: 'Anyone with a job who has to describe their work later: in a resume, a performance review, a promotion case or an interview. It suits people who have forgotten half of what they did by the time someone asks.' },
  { q: 'How is it different from asking AI to write my resume?', a: 'An AI assistant only knows what is in the resume you upload, so it rephrases the same lines or makes things up. Flexmywork reads your own log first. We find the entries that match the job and write from those, so every line traces back to a day you actually logged.' },
  { q: 'Does Flexmywork make things up?', a: 'No. We match a job description against entries you wrote. If you never did something, it is not in your log and it does not go in your resume.' },
  { q: 'What can I keep in it?', a: 'What you did each day, what you learned and what was hard. It files itself under your companies, projects and skills. You can bring in the resume you have, so you do not start from an empty page.' },
  { q: 'Can it help me find the next job?', a: 'Yes. Say the role you want and the companies you dream of. It looks for openings, shows which parts of each your log already covers and what is missing, and builds a resume for that one job from your own entries.' },
  { q: 'Does it work with Claude, ChatGPT and other assistants?', a: 'Yes. Connect Claude, ChatGPT, Codex, Claude Code, Gemini CLI, Cursor or VS Code once. Then your assistant reads your log, projects and resumes as they are at that moment, finds what proves each point of a job, and can save a fitted copy of your resume. You choose what it may see.' },
  { q: 'Is Flexmywork free?', a: `The whole work log is free, with no limit on how much you write, and so is export. Two paid plans, Plus and Pro, add more resumes, more space and more companies to follow. ${PRICE_LINE}${OPEN ? '' : ' They open after launch, so nobody can buy them yet.'} The code is also free to host yourself.` },
  { q: 'Is Flexmywork open source?', a: 'Yes. The code is public on GitHub under the MIT licence, and you can host it yourself. The Flexmywork name and logo are not part of that licence.' },
  { q: LIVE ? 'Is it open?' : 'When does it open?', a: LIVE ? `Yes. Make an account and start for free. It has ${FIRST}.` : `Soon, one account at a time. Join the list on this page and we email you when yours is ready. Until then you can look around as a guest. It has ${FIRST}.` },
];
