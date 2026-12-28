// The plain facts about Flexmywork, kept in one place. The homepage questions (Faq.astro), their FAQPage
// data, the Organization and SoftwareApplication data (Base.astro) and the two files for AI assistants
// (pages/llms.txt.ts, pages/llms-full.txt.ts) are all built from this file, so they cannot drift apart.
import { OPEN, PRICE_LINE } from './pricing';

export const ABOUT = 'Flexmywork is a work log. You write down what you really did, a line a day. It reads your log as its memory of you and builds resumes and learning plans and finds your documents from it. It never invents.';
export const WHO = 'Anyone with a job who has to describe their work later: in a resume, a performance review, a promotion case or an interview.';
export const STATUS = 'Not open yet. Today the site is a waitlist. The first version opens on 1 January 2027, with the work log, resumes built from it, a job search, interview practice and a personal website.';
export const PRICING = `Free for the whole work log, with export. Two paid plans, Plus and Pro, raise the limits on resumes, space, companies followed and pages read. ${PRICE_LINE}${OPEN ? '' : ' They are not on sale yet: they open after launch.'} The code is open source and free to host yourself.`;
export const REPO = 'https://github.com/imswarnil/flexmywork';
export const EMAIL = 'admin@flexmywork.com';

export const faqs: { q: string; a: string }[] = [
  { q: 'What is Flexmywork?', a: 'Flexmywork is a work log. You write down what you did, learned and shipped, about a line a day, and keep your career documents beside it. When you need a resume, notes for a review or a plan for your next role, it is built from that log instead of from memory.' },
  { q: 'Who is it for?', a: 'Anyone with a job who has to describe their work later: in a resume, a performance review, a promotion case or an interview. It suits people who have forgotten half of what they did by the time someone asks.' },
  { q: 'How is it different from asking AI to write my resume?', a: 'An AI assistant only knows what is in the resume you upload, so it rephrases the same lines or makes things up. Flexmywork reads your own log first. We find the entries that match the job and write from those, so every line traces back to a day you actually logged.' },
  { q: 'Does Flexmywork make things up?', a: 'No. We match a job description against entries you wrote. If you never did something, it is not in your log and it does not go in your resume.' },
  { q: 'What can I keep in it?', a: 'Daily work notes, things you learned, projects, and documents such as offer letters, payslips, certificates and appraisals, so you can find them in seconds.' },
  { q: 'Can it tell me what to study for a role?', a: 'Yes. Given a target role or a job, it compares what the role asks for with what your log shows you have done, and points at the gaps.' },
  { q: 'Is Flexmywork free?', a: `The whole work log is free, with no limit on how much you write, and so is export. Two paid plans, Plus and Pro, add more resumes, more space and more companies to follow. ${PRICE_LINE}${OPEN ? '' : ' They open after launch, so nobody can buy them yet.'} The code is also free to host yourself.` },
  { q: 'Is Flexmywork open source?', a: 'Yes. The code is public on GitHub under the MIT licence, and you can host it yourself. The Flexmywork name and logo are not part of that licence.' },
  { q: 'When does it open?', a: 'The first version opens on 1 January 2027, with the work log, resumes built from it, a job search, interview practice and a personal website. Join the waitlist on this page and we will email you the day it opens.' },
];
