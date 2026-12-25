// The blog as an RSS feed, for feed readers and for assistants that follow feeds.
import type { APIRoute } from 'astro';
import { posts } from '../lib/blog';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const GET: APIRoute = async () => {
  const site = 'https://www.flexmywork.com';
  const items = (await posts()).map((p) => `    <item>
      <title>${esc(p.data.title)}</title>
      <link>${site}/blog/${p.id}</link>
      <guid>${site}/blog/${p.id}</guid>
      <pubDate>${p.data.date.toUTCString()}</pubDate>
      <description>${esc(p.data.description)}</description>
    </item>`).join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
    <title>Flexmywork blog</title>
    <link>${site}/blog</link>
    <description>Notes from building Flexmywork, the work log that AI reads as its memory of you.</description>
    <language>en</language>
${items}
</channel></rss>
`;
  return new Response(xml, { headers: { 'content-type': 'application/rss+xml; charset=utf-8' } });
};
