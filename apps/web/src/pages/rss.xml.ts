// The blog as an RSS feed, for feed readers and for assistants that follow feeds.
import type { APIRoute } from 'astro';
import { posts } from '../lib/blog';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const GET: APIRoute = async () => {
  const site = 'https://flexmywork.com';
  const all = await posts();
  const items = all.map((p) => `    <item>
      <title>${esc(p.data.title)}</title>
      <link>${site}/blog/${p.id}</link>
      <guid isPermaLink="true">${site}/blog/${p.id}</guid>
      <pubDate>${p.data.date.toUTCString()}</pubDate>
      <category>${esc(p.data.tag)}</category>
      <description>${esc(p.data.description)}</description>
    </item>`).join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
    <title>Flexmywork blog</title>
    <link>${site}/blog</link>
    <atom:link href="${site}/rss.xml" rel="self" type="application/rss+xml" />
    <description>Notes from building Flexmywork, the work log that remembers your work for you.</description>
    <language>en</language>${all[0] ? `\n    <lastBuildDate>${(all[0].data.updated ?? all[0].data.date).toUTCString()}</lastBuildDate>` : ''}
${items}
</channel></rss>
`;
  return new Response(xml, { headers: { 'content-type': 'application/rss+xml; charset=utf-8' } });
};
