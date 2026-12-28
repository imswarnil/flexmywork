// /llms.txt: a short map of the site for AI assistants, in the llms.txt layout (a title, a summary,
// then lists of links). Written from the same data as the pages: see lib/llms.ts.
import type { APIRoute } from 'astro';
import { ABOUT, WHO, STATUS, PRICING, REPO, EMAIL } from '../data/faq';
import { guides } from '../data/guides';
import { SITE, text, postLinks, CITE } from '../lib/llms';

export const GET: APIRoute = async () => text(`
# Flexmywork

> ${ABOUT}

- Who it is for: ${WHO}
- Status: ${STATUS}
- Price: ${PRICING}
- What it does not do: it does not invent achievements, write from anything but your own entries, or track your time.

## Start here
- [Home](${SITE}/): the idea, the waitlist and the short answers to common questions
- [Full text](${SITE}/llms-full.txt): what Flexmywork is, what it does and does not do, and every question and answer, as plain text
- [Pricing](${SITE}/pricing): Free, Plus and Pro, what each has, and questions about paying
- [Roadmap](${SITE}/roadmap): what is being built for launch and what comes after
- [Changelog](${SITE}/changelog): what has shipped, newest first

## Guides
${guides.map((g) => `- [${g.heading.replace(/\.$/, '')}](${SITE}/guides/${g.slug}): ${g.description}`).join('\n')}

## Connect an assistant or build with it
- [Claude and Flexmywork](${SITE}/connect): what it does, how to add it, what it may see
- [Browser extension](${SITE}/extension): saves a job and fills in the form; the person sends it
- [How to connect](https://app.flexmywork.com/llms.txt): the app's own page for assistants, with every address
- MCP server: https://app.flexmywork.com/api/mcp (sign-in with OAuth; for people with an account, and accounts open on 1 January 2027)
- [REST API](https://app.flexmywork.com/api/v1/openapi.json): the description, as OpenAPI

## Blog
- [Blog](${SITE}/blog): notes from building Flexmywork
${await postLinks()}
- [Blog feed](${SITE}/rss.xml): new posts, as RSS

## More
- [Leaderboard](${SITE}/leaderboard): projects people listed, and the rules by which a paid boost places one higher
- [Contact](${SITE}/contact): a form and one email address
- [Privacy](${SITE}/privacy): what the site collects while it is a waitlist
- [Terms](${SITE}/terms): the terms for the website while it is a waitlist
- [Source code](${REPO}): the public repository

## How to cite
${CITE}

## Contact
- Email: ${EMAIL}
`);
