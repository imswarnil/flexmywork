// The blog. Posts are written and published in the admin console and read from the public API when the
// site is built (lib/console-posts.mjs). Files in src/content/blog/ are not read.
import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { consolePosts as read } from './lib/console-posts.mjs';
import { withBlocks } from './lib/post-blocks.mjs';

const MEDIA = /^https:\/\/flexmywork\.com\/media\/[A-Za-z0-9][A-Za-z0-9/_.-]*$/;

const schema = z.object({
  title: z.string().min(3),
  description: z.string().min(60).max(165),
  date: z.coerce.date(),
  updated: z.coerce.date().optional(),
  tag: z.string().default('Notes'),
  // a picture for the top of the post and for link previews
  cover: z.string().optional(),
  coverAlt: z.string().optional(),
}).refine((p) => !p.cover || (p.coverAlt ?? '').trim().length >= 5, { path: ['coverAlt'], message: 'A post with a cover needs coverAlt: a few words that describe the picture.' });

const consolePosts = defineCollection({
  loader: {
    name: 'console-posts',
    load: async ({ store, parseData, renderMarkdown, generateDigest, logger }) => {
      store.clear();
      for (const p of (await read()).posts) {
        const id = String(p?.slug ?? '');
        try {
          if (!/^[a-z0-9-]{3,80}$/.test(id) || id === 'index') throw new Error('the address is not valid');
          if (p.cover && !MEDIA.test(String(p.cover))) throw new Error('the cover is not one of our pictures');
          const body = String(p.body ?? '');
          const data = await parseData({ id, data: { title: p.title, description: p.description, date: p.date, updated: p.updatedAt || undefined, tag: p.tag || undefined, cover: p.cover || undefined, coverAlt: p.coverAlt || undefined } });
          store.set({ id, data, body, rendered: await renderMarkdown(withBlocks(body)), digest: generateDigest({ ...p }) });
        } catch (err) {
          logger.warn(`Left out the console post "${id.slice(0, 80)}": ${err instanceof Error ? err.message : 'error'}`);
        }
      }
    },
  },
  schema,
});

// which set of console posts this build holds, published as /posts-version.txt
const postsVersion = defineCollection({
  loader: async () => [{ id: 'version', value: (await read()).version }],
  schema: z.object({ value: z.string() }),
});

export const collections = { consolePosts, postsVersion };
