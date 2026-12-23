import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

// Static marketing site -> S3 + CloudFront. i18n: en (default, no prefix), hi, es.
export default defineConfig({
  site: 'https://www.flexmywork.com',
  output: 'static',
  trailingSlash: 'ignore',
  i18n: {
    defaultLocale: 'en',
    locales: ['en', 'hi', 'es'],
    routing: { prefixDefaultLocale: false, redirectToDefaultLocale: false },
  },
  integrations: [
    sitemap({
      i18n: { defaultLocale: 'en', locales: { en: 'en', hi: 'hi', es: 'es' } },
    }),
  ],
  vite: { plugins: [tailwindcss()] },
});
