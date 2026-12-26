// Every published post as a list, for the admin console: what the live site really holds, to compare with
// what was published there. All of this is already public on the pages.
import type { APIRoute } from 'astro';
import { posts } from '../../lib/blog';

export const GET: APIRoute = async () => {
  const list = (await posts()).map((p) => ({
    slug: p.id, title: p.data.title, description: p.data.description, tag: p.data.tag,
    date: p.data.date.toISOString().slice(0, 10), cover: p.data.cover ?? '', coverAlt: p.data.coverAlt ?? '', from: 'console',
  }));
  return new Response(JSON.stringify({ ok: true, posts: list }), { headers: { 'content-type': 'application/json; charset=utf-8' } });
};
