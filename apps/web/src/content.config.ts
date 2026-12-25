// The blog has two sources. Markdown files in src/content/blog/ (the file name is the address), and
// posts published from the admin console, fetched from the public API when the site is built. If that
// fetch fails the site is built with the file posts alone. POSTS_URL points it somewhere else for a
// test: another address, or a JSON file on disk.
import { readFile } from 'node:fs/promises';
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const POSTS_URL = process.env.POSTS_URL || 'https://flexmywork.com/api/posts';
const MEDIA = /^https:\/\/flexmywork\.com\/media\/[A-Za-z0-9][A-Za-z0-9/_.-]*$/;

const schema = z.object({
  title: z.string().min(3),
  description: z.string().min(60).max(165),
  date: z.coerce.date(),
  updated: z.coerce.date().optional(),
  tag: z.string().default('Notes'),
  draft: z.boolean().default(false),
  // a picture for the top of the post and for link previews: a path on the site or an https address
  cover: z.string().regex(/^(\/(?!\/)|https:\/\/)/).optional(),
  coverAlt: z.string().optional(),
}).refine((p) => !p.cover || (p.coverAlt ?? '').trim().length >= 5, { path: ['coverAlt'], message: 'A post with a cover needs coverAlt: a few words that describe the picture.' });

type Fetched = { version: string; posts: Record<string, unknown>[] };
let fetched: Promise<Fetched> | undefined;
/** One fetch for the whole build. `version` is "none" when nothing could be read. */
const consoleData = () => (fetched ??= (async () => {
  try {
    const text = /^https?:\/\//.test(POSTS_URL)
      ? await fetch(POSTS_URL, { signal: AbortSignal.timeout(15000), headers: { accept: 'application/json' } }).then((r) => { if (!r.ok) throw new Error(`status ${r.status}`); return r.text(); })
      : await readFile(POSTS_URL, 'utf8');
    const data = JSON.parse(text);
    if (data?.ok !== true || !Array.isArray(data.posts)) throw new Error('the answer is not a list of posts');
    return { version: String(data.version ?? '0'), posts: data.posts };
  } catch (err) {
    console.warn(`[blog] WARNING: posts from the admin console were not loaded (${err instanceof Error ? err.message : 'error'}). Building with the posts in the repository only.`);
    return { version: 'none', posts: [] };
  }
})());

const blog = defineCollection({ loader: glob({ pattern: '**/*.md', base: './src/content/blog' }), schema });

const consolePosts = defineCollection({
  loader: {
    name: 'console-posts',
    load: async ({ store, parseData, renderMarkdown, generateDigest, logger }) => {
      store.clear();
      for (const p of (await consoleData()).posts) {
        const id = String(p?.slug ?? '');
        try {
          if (!/^[a-z0-9-]{3,80}$/.test(id) || id === 'index') throw new Error('the address is not valid');
          if (p.cover && !MEDIA.test(String(p.cover))) throw new Error('the cover is not one of our pictures');
          const body = String(p.body ?? '');
          const data = await parseData({ id, data: { title: p.title, description: p.description, date: p.date, updated: p.updatedAt || undefined, tag: p.tag || undefined, cover: p.cover || undefined, coverAlt: p.coverAlt || undefined } });
          store.set({ id, data, body, rendered: await renderMarkdown(body), digest: generateDigest({ ...p }) });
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
  loader: async () => [{ id: 'version', value: (await consoleData()).version }],
  schema: z.object({ value: z.string() }),
});

export const collections = { blog, consolePosts, postsVersion };
