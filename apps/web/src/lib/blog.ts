import { getCollection, getEntry } from 'astro:content';

const load = async () => (await getCollection('consolePosts')).sort((a, b) => +b.data.date - +a.data.date);
let all: ReturnType<typeof load> | undefined;
/** Published posts, newest first. Read once per build; while developing, read each time so an edit shows. */
export const posts = () => (import.meta.env.PROD ? (all ??= load()) : load());
/** The version of the console posts this build was made with ("none" when they could not be read). */
export const postsVersion = async () => (await getEntry('postsVersion', 'version'))?.data.value ?? 'none';
/** Minutes to read, at 220 words a minute. */
export const minutes = (text: string) => Math.max(1, Math.round(text.trim().split(/\s+/).length / 220));
export const day = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
