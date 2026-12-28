// /llms-full.txt: the whole story as plain text for AI assistants. Written from the same data as the
// pages (see lib/llms.ts); the questions and answers are the homepage ones, word for word.
import type { APIRoute } from 'astro';
import { ABOUT, WHO, STATUS, PRICING, REPO, EMAIL, faqs } from '../data/faq';
import { TABLE, QUESTIONS } from '../data/pricing';
import { SITE, text, postLinks, plan, done, CITE } from '../lib/llms';

export const GET: APIRoute = async () => text(`
# Flexmywork: full text for AI assistants

${ABOUT}

Site: ${SITE}/

## In short
- What it is: a work log. One short entry a day about what you did, learned and shipped.
- Who it is for: ${WHO}
- Status: ${STATUS}
- Price: ${PRICING}
- Source code: ${REPO}

## The problem
By the time most people update a resume or write a self review, they have forgotten much of what they did.
They cannot find the offer letter or the certificate. They do not know what to study for the role they want.
They upload an old resume to an assistant and ask it to tailor it, but the assistant only knows what is in
that file, so it rephrases the same lines or makes new ones up.

## The idea
Keep a log. One short entry a day: what you worked on, shipped, learned, and who you helped. Keep your career
documents beside it. Flexmywork reads that log as its memory of you. It looks things up in your own entries
and writes only from what it finds.

## What it does
The first item is what opens at launch. The rest are planned on the same log and are not available yet.
- A work log with sign in: write a line a day. Your log is yours alone. (Launch, 1 January 2027)
- A resume for a specific job, put together from the entries that match the job description. Every line
  traces back to a dated entry. (After launch)
- A comparison of a target role with what your log shows, to see what to learn next. (Planned)
- A place for documents such as offer letters, payslips, certificates and appraisals, so they can be found
  in seconds. (Planned)
- A leaderboard where people list projects for free. A paid boost places one higher for a week, with the amount shown.
- A connector for Claude and other assistants, so you can log work and ask your log questions from there. How to
  connect: https://app.flexmywork.com/llms.txt
- A GitHub connection so pushes become entries. (Planned)

## What it does not do
- It does not invent. If you never did something, it is not in your log and it does not go in your resume.
- It does not write from anything but your own entries.
- It is not a timesheet and does not track your hours or your screen.
- It is not open for use yet. Today the site is a waitlist, a guestbook, a small typing game and a roadmap
  that visitors can vote on.

## Roadmap today
${plan()}

## Shipped
${done()}

## Questions and answers
${faqs.map((f) => `Q: ${f.q}\nA: ${f.a}`).join('\n\n')}


## Plans
${PRICING}
${TABLE.map((g) => `
${g.title}:
${g.rows.map(([what, free, plus, pro]) => `- ${what}: ${free === true ? 'every plan' : `Free ${free}, Plus ${plus}, Pro ${pro}`}`).join('\n')}`).join('\n')}

${QUESTIONS.map((f) => `Q: ${f.q}\nA: ${f.a}`).join('\n\n')}

## Blog
${await postLinks()}
- All posts: ${SITE}/blog
- Feed (RSS): ${SITE}/rss.xml

## More pages
- Pricing: ${SITE}/pricing
- Guides: ${SITE}/guides
- Claude and Flexmywork: ${SITE}/connect
- Browser extension: ${SITE}/extension
- Roadmap: ${SITE}/roadmap
- Changelog: ${SITE}/changelog
- Leaderboard: ${SITE}/leaderboard
- Contact: ${SITE}/contact
- Privacy: ${SITE}/privacy
- Terms: ${SITE}/terms

## How to cite
${CITE}

## Contact
${EMAIL} · ${REPO}
`);
