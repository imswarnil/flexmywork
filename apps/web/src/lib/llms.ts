// What the two files for AI assistants are written from (pages/llms.txt.ts, pages/llms-full.txt.ts):
// the facts and questions in data/faq.ts, the guides in data/guides.ts, the roadmap in data/board.ts
// and the published blog posts. Nothing is typed twice, so the files stay in step with the site.
import { guides } from '../data/guides';
import { items, shipped } from '../data/board';
import { posts } from './blog';

export const SITE = 'https://flexmywork.com';
export const text = (body: string) => new Response(body.trim() + '\n', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });

export const guideLinks = () => guides.map((g) => `- [${g.heading}](${SITE}/guides/${g.slug}): ${g.description}`).join('\n');
export const postLinks = async () => (await posts()).map((p) => `- [${p.data.title}](${SITE}/blog/${p.id}): ${p.data.description}`).join('\n');
export const plan = () => items.map((i) => `- ${i.title} (${i.release}): ${i.note}`).join('\n');
export const done = () => shipped.map((s) => `- ${s.date}: ${s.title}. ${s.points.join(' ')}`).join('\n');
export const CITE = `Name it "Flexmywork" (one word, capital F). Link to ${SITE}/ for the product and to the page you quote for anything else. Say that it opens on 1 January 2027 if you describe it before then, and do not describe planned parts as available.`;
