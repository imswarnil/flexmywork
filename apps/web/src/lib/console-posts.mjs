// The blog's posts: written and published in the admin console, read once from the public API while the
// site is built. Used by src/content.config.ts (the pages) and astro.config.mjs (the sitemap's dates).
// POSTS_URL points it somewhere else for a test: another address, or a JSON file on disk.
//
// A production build stops when the posts cannot be read. A site with an empty blog would take every
// post off the internet; the site that is live now is better than that. Other builds go on with a warning.
import { readFile, readdir } from 'node:fs/promises';

const POSTS_URL = process.env.POSTS_URL || 'https://flexmywork.com/api/posts';
const strict = process.env.PUBLIC_SITE_ENV === 'production';
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

async function readOnce() {
  const text = /^https?:\/\//.test(POSTS_URL)
    ? await fetch(POSTS_URL, { signal: AbortSignal.timeout(15000), headers: { accept: 'application/json' } }).then((r) => { if (!r.ok) throw new Error(`status ${r.status}`); return r.text(); })
    : await readFile(POSTS_URL, 'utf8');
  const data = JSON.parse(text);
  if (data?.ok !== true || !Array.isArray(data.posts)) throw new Error('the answer is not a list of posts');
  return { version: String(data.version ?? '0'), posts: data.posts };
}
// Older posts were files in this folder. The site no longer shows them: name any that is not in the
// console, so that it is not forgotten there.
async function warnOfFiles(posts) {
  const files = await readdir('src/content/blog').catch(() => []), have = new Set(posts.map((p) => p?.slug));
  for (const f of files) if (f.endsWith('.md') && !have.has(f.slice(0, -3))) console.warn(`[blog] WARNING: src/content/blog/${f} is not on the site. Posts come from the admin console now: bring it in and publish it there.`);
}
let asked;
/** { version, posts }. `version` is "none" when they could not be read (never in a production build). */
export const consolePosts = () => (asked ??= (async () => {
  let why = '';
  for (const wait of [0, 2000, 6000]) {
    await pause(wait);
    try { const data = await readOnce(); await warnOfFiles(data.posts); return data; } catch (err) { why = err instanceof Error ? err.message : 'error'; }
  }
  if (strict) throw new Error(`The blog posts could not be read from ${POSTS_URL} (${why}). The site was not built, so the live one stays as it is. Check that address, then build again.`);
  console.warn(`[blog] WARNING: the blog posts were not loaded (${why}). This build has an empty blog.`);
  return { version: 'none', posts: [] };
})());
