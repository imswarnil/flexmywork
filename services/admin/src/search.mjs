// Search everything: one box in the console that looks across what the other pages already show.
// The token and group are checked in handler.mjs before this runs. It reads through the same functions
// the pages use, so it can never see more than they do, and it gives back less: a few results of each
// kind, with a short line each. A message's address is neither searched nor returned.
// What was read is kept for half a minute, so typing a word does not read the tables once per letter.
const PER_KIND = 5, MIN = 2, MAX = 80, DETAIL = 140, KEEP_MS = 30000;
const json = (statusCode, obj) => ({ statusCode, headers: { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" }, body: JSON.stringify(obj) });
const short = (v, max = DETAIL) => { const s = String(v ?? "").replace(/\s+/g, " ").trim(); return s.length > max ? s.slice(0, max - 1) + "…" : s; };
const soft = async (name, fn) => { try { return (await fn()) || []; } catch (err) { console.error(`search ${name} error`, err?.name || "error"); return []; } };

// kind: [where it comes from, section it opens, what is searched, how one result reads]
const KINDS = {
  user: ["users", "users", (p) => [p.email], (p) => ({ title: p.email, detail: p.status === "active" ? "On the list" : p.status === "none" ? "Not on the list" : "Unsubscribed", id: p.email })],
  account: ["accounts", "accounts", (a) => [a.email], (a) => ({ title: a.email, detail: `Can sign in · ${a.status}`, id: a.id })],
  message: ["messages", "messages", (m) => [m.name, m.topic, m.message], (m) => ({ title: short(m.name, 80) || "No name", detail: short(`${m.topic || "other"} · ${m.message || ""}`), id: m.id })],
  note: ["notes", "guestbook", (n) => [n.message], (n) => ({ title: short(n.message), detail: "Guestbook note", id: n.id })],
  newsletter: ["campaigns", "newsletter", (c) => [c.subject], (c) => ({ title: short(c.subject), detail: c.state === "sent" ? "Sent" : c.state === "sending" ? "Sending" : "Draft", id: c.id })],
  post: ["posts", "blog", (p) => [p.title, p.description, p.tag], (p) => ({ title: short(p.title), detail: `${p.status === "published" ? "Published" : "Draft"}${p.tag ? ` · ${short(p.tag, 30)}` : ""}`, id: p.slug })],
  roadmap: ["roadmap", "roadmap", (c) => [c.title, c.note], (c) => ({ title: short(c.title), detail: short(c.note), id: c.id })],
  changelog: ["changelog", "changelog", (s) => [s.title, ...(s.points || []), ...(s.items || []).map((i) => i.title)], (s) => ({ title: short(s.title), detail: short(s.date, 10), id: s.id })],
};

/** `sources`: { users, accounts, messages, notes, campaigns, posts, board }, each a function that reads rows. */
export function makeSearch(sources) {
  let kept = { at: 0, data: null };
  const read = async () => {
    if (kept.data && Date.now() - kept.at < KEEP_MS) return kept.data;
    const [users, accounts, messages, notes, campaigns, posts, board] = await Promise.all(["users", "accounts", "messages", "notes", "campaigns", "posts", "board"].map((k) => soft(k, sources[k])));
    const data = { users, accounts, messages, notes, campaigns, posts, roadmap: board?.roadmap || [], changelog: board?.changelog || [] };
    kept = { at: Date.now(), data };
    return data;
  };
  const search = async (body) => {
    const q = typeof body.q === "string" ? body.q.trim().toLowerCase() : "";
    if (q.length < MIN || q.length > MAX) return json(400, { ok: false, error: "Type at least two letters." });
    const data = await read(), results = [];
    for (const [kind, [from, section, text, shape]] of Object.entries(KINDS)) {
      let n = 0;
      for (const row of data[from] || []) {
        if (!text(row).some((t) => String(t ?? "").toLowerCase().includes(q))) continue;
        const r = shape(row);
        if (r.id) results.push({ kind, title: r.title, detail: r.detail, section, id: r.id });
        if (++n >= PER_KIND) break;
      }
    }
    return json(200, { ok: true, results });
  };
  search.forget = () => { kept = { at: 0, data: null }; };   // after a change, and for tests
  return search;
}
