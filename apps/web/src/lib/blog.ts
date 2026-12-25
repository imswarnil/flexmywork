import { getCollection, getEntry } from 'astro:content';

async function load() {
  const live = (import.meta.env.PUBLIC_SITE_ENV ?? 'production') === 'production';
  const files = await getCollection('blog');
  const taken = new Set(files.map((p) => p.id));
  const written = (await getCollection('consolePosts')).filter((p) => {
    if (taken.has(p.id)) console.warn(`[blog] WARNING: the console post "${p.id}" is left out, a file post has that address.`);
    return !taken.has(p.id);
  });
  return [...files.filter((p) => !live || !p.data.draft), ...written].sort((a, b) => +b.data.date - +a.data.date);
}
let all: ReturnType<typeof load> | undefined;
/** Published posts, newest first: the files in the repository and the ones written in the admin console.
 *  When both have the same address the file wins. Draft files show only outside production.
 *  Read once per build; while developing, read each time so an edit shows. */
export const posts = () => (import.meta.env.PROD ? (all ??= load()) : load());
/** The version of the console posts this build was made with ("none" when they could not be read). */
export const postsVersion = async () => (await getEntry('postsVersion', 'version'))?.data.value ?? 'none';
/** Minutes to read, at 220 words a minute. */
export const minutes = (text: string) => Math.max(1, Math.round(text.trim().split(/\s+/).length / 220));
export const day = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
