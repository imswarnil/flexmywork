import { readFileSync, readdirSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

// The sitemap gives a "last changed" date only where we know the real one: a blog post's `date`, and a
// guide's `updated` in src/data/guides.ts (read as text here, so keep `slug` before `updated` there).
// A date that moves on every build teaches search engines to ignore all of them.
const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const changed = {};
for (const f of readdirSync(new URL('./src/content/blog/', import.meta.url)).filter((n) => n.endsWith('.md'))) {
  const date = (read(`./src/content/blog/${f}`).match(/^date:\s*(\S+)/m) || [])[1];
  if (date) changed[`/blog/${f.slice(0, -3)}`] = new Date(date).toISOString();
}
for (const [, slug, day] of read('./src/data/guides.ts').matchAll(/slug: '([^']+)'[\s\S]*?updated: '([^']+)'/g))
  changed[`/guides/${slug}`] = new Date(day).toISOString();

// Static marketing site -> S3 + CloudFront. English only (i18n removed for now).
export default defineConfig({
  site: 'https://flexmywork.com',
  output: 'static',
  trailingSlash: 'ignore',
  // styles go out as stylesheet files, never as blocks of CSS in the page head
  build: { inlineStylesheets: 'never' },
  integrations: [sitemap({
    // /brand/* are internal review pages (logo options, social images): never in the sitemap
    filter: (page) => !page.includes('/brand/') && !page.includes('/unsubscribe') && !page.includes('/404'),
    // one spelling of every address, the same as the page's canonical link: no slash at the end
    serialize(item) {
      const url = new URL(item.url);
      const path = url.pathname.replace(/\/$/, '');
      return { url: path ? url.origin + path : item.url, ...(changed[path] && { lastmod: changed[path] }) };
    },
  })],
  vite: { plugins: [tailwindcss()] },
});
