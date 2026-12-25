import { getCollection } from 'astro:content';

/** Published posts, newest first. Drafts show only outside production. */
export async function posts() {
  const live = (import.meta.env.PUBLIC_SITE_ENV ?? 'production') === 'production';
  return (await getCollection('blog', (p) => !live || !p.data.draft)).sort((a, b) => +b.data.date - +a.data.date);
}
/** Minutes to read, at 220 words a minute. */
export const minutes = (text: string) => Math.max(1, Math.round(text.trim().split(/\s+/).length / 220));
export const day = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
