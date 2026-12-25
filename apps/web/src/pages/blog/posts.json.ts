// Every published post as a list, for the admin console: it shows the posts that are files in the
// repository beside the ones written there. `from` says which is which. A file post carries its
// Markdown, so the console can copy it in to be edited; all of this is already public on the page.
import type { APIRoute } from 'astro';
import { posts } from '../../lib/blog';

export const GET: APIRoute = async () => {
  const list = (await posts()).map((p) => {
    const file = p.collection === 'blog';
    return {
      slug: p.id, title: p.data.title, description: p.data.description, tag: p.data.tag,
      date: p.data.date.toISOString().slice(0, 10), cover: p.data.cover ?? '', coverAlt: p.data.coverAlt ?? '',
      from: file ? 'file' : 'console', ...(file ? { body: p.body ?? '' } : {}),
    };
  });
  return new Response(JSON.stringify({ ok: true, posts: list }), { headers: { 'content-type': 'application/json; charset=utf-8' } });
};
