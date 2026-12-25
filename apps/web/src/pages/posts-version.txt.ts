// Which set of console posts this build holds. The deploy workflow compares it with the API's
// `version` every half hour and rebuilds the site when they differ.
import type { APIRoute } from 'astro';
import { postsVersion } from '../lib/blog';

export const GET: APIRoute = async () => new Response(await postsVersion(), { headers: { 'content-type': 'text/plain; charset=utf-8' } });
