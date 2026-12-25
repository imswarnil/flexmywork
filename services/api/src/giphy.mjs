// One search of GIPHY, shared by the public API (guestbook) and the app API (log entries). The key
// stays on the server. Only picture addresses that cleanGif accepts are returned.
import { cleanGif } from "./gif.mjs";

export async function searchGiphy(key, q, { limit = 12 } = {}) {
  const res = await fetch(`https://api.giphy.com/v1/gifs/search?${new URLSearchParams({ api_key: key, q, limit: String(limit), rating: "g", lang: "en" })}`, { signal: AbortSignal.timeout(4000) });
  if (!res.ok) throw Object.assign(new Error("giphy"), { name: res.status === 429 ? "GiphyBusy" : "GiphyError" });
  return ((await res.json()).data || [])
    .filter((g) => /^[A-Za-z0-9]{8,40}$/.test(g.id || ""))
    .map((g) => ({ gif: cleanGif(`https://media.giphy.com/media/${g.id}/giphy.gif`), small: cleanGif(`https://media.giphy.com/media/${g.id}/100w.gif`), title: String(g.title || "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 80) }))
    .filter((g) => g.gif && g.small);
}
