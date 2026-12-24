import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

// Static marketing site -> S3 + CloudFront. English only (i18n removed for now).
export default defineConfig({
  site: 'https://www.flexmywork.com',
  output: 'static',
  trailingSlash: 'ignore',
  // /brand/* are internal review pages (logo options, social images): never in the sitemap
  integrations: [sitemap({
    filter: (page) => !page.includes('/brand/') && !page.includes('/unsubscribe') && !page.includes('/404'),
    changefreq: 'weekly', priority: 1, lastmod: new Date(),
  })],
  vite: { plugins: [tailwindcss()] },
});
