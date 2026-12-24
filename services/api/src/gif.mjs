// A note on the wall may carry one GIF. We never accept an arbitrary image address: only files
// served by GIPHY or Tenor, over https. That keeps other people's trackers and anything that is
// not a picture off the page. Returns a clean address, "" for no GIF, or null if it is not allowed.
const MEDIA_HOSTS = /^(media\d?\.giphy\.com|i\.giphy\.com|media\d?\.tenor\.com|c\.tenor\.com)$/;
const GIPHY_ID = /^[A-Za-z0-9]{8,40}$/;

export function cleanGif(input) {
  const raw = String(input ?? "").trim();
  if (!raw) return "";
  if (raw.length > 300) return null;
  let u;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
  const host = u.hostname.toLowerCase();

  // a GIPHY page link, as copied from the address bar: https://giphy.com/gifs/some-words-ID
  if (host === "giphy.com" || host === "www.giphy.com") {
    const m = u.pathname.match(/^\/(?:gifs|stickers|clips)\/(?:[^/]*-)?([A-Za-z0-9]+)\/?$/);
    return m && GIPHY_ID.test(m[1]) ? `https://media.giphy.com/media/${m[1]}/giphy.gif` : null;
  }
  if (!MEDIA_HOSTS.test(host)) return null;
  if (!/^\/[A-Za-z0-9_\-./]+\.(gif|webp)$/.test(u.pathname) || u.pathname.includes("..")) return null;
  return `https://${host}${u.pathname}`; // query string and fragment dropped
}
