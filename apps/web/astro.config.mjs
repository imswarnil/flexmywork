import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { consolePosts } from './src/lib/console-posts.mjs';
import { publicPage } from './src/lib/public-page.mjs';

// The sitemap gives a "last changed" date only where we know the real one: when a blog post was last saved.
// A date that moves on every build teaches search engines to ignore all of them.
async function changed(path) {
  if (!path.startsWith('/blog/')) return {};
  const post = (await consolePosts()).posts.find((p) => p?.slug === path.slice(6)), at = new Date(post?.updatedAt || post?.date || NaN);
  return Number.isNaN(+at) ? {} : { lastmod: at.toISOString() };
}

// Static marketing site -> S3 + CloudFront. English only (i18n removed for now).
export default defineConfig({
  site: 'https://flexmywork.com',
  output: 'static',
  trailingSlash: 'ignore',
  // styles go out as stylesheet files, never as blocks of CSS in the page head
  build: { inlineStylesheets: 'never' },
  integrations: [publicPage(), sitemap({
    // /brand/* are internal review pages (logo options, social images): never in the sitemap. The roadmap is not linked while the site
    // speaks only of what works today; its address still opens it.
    filter: (page) => !page.includes('/brand/') && !page.endsWith('/roadmap/') && !page.endsWith('/roadmap') && !page.includes('/unsubscribe') && !page.includes('/404'),
    // one spelling of every address, the same as the page's canonical link: no slash at the end
    async serialize(item) {
      const url = new URL(item.url);
      const path = url.pathname.replace(/\/$/, '');
      return { url: path ? url.origin + path : item.url, ...(await changed(path)) };
    },
  })],
  vite: { plugins: [tailwindcss()] },
});
