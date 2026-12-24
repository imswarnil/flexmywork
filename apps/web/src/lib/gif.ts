// The same rule the API applies (services/api/src/gif.mjs), repeated here so the page can preview a
// GIF before posting and never puts an address it has not checked into an <img>.
// Returns a clean address, '' for none, or null when the link is not allowed.
const MEDIA_HOSTS = /^(media\d?\.giphy\.com|i\.giphy\.com|media\d?\.tenor\.com|c\.tenor\.com)$/;

export function cleanGif(input: unknown): string | null {
  const raw = String(input ?? '').trim();
  if (!raw) return '';
  if (raw.length > 300) return null;
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
  const host = u.hostname.toLowerCase();
  if (host === 'giphy.com' || host === 'www.giphy.com') {
    const m = u.pathname.match(/^\/(?:gifs|stickers|clips)\/(?:[^/]*-)?([A-Za-z0-9]{8,40})\/?$/);
    return m ? `https://media.giphy.com/media/${m[1]}/giphy.gif` : null;
  }
  if (!MEDIA_HOSTS.test(host)) return null;
  if (!/^\/[A-Za-z0-9_\-./]+\.(gif|webp)$/.test(u.pathname)) return null;
  return `https://${host}${u.pathname}`;
}
