// Visits as numbers, and the visits of people who allowed it. The token and group are checked in handler.mjs.
//
// The rows are described in services/DATA.md, section 2. Counts are read a day at a time with a Query on one
// key; the table is never scanned. A day that is over does not change, so it is kept while the function is warm.
// Until the table exists, or before anything was counted, `ready` is false and every number is zero.
import { BatchWriteCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { db, day, DAY, each, ok, rangeOf, soft, SIGNALS_TABLE } from "./kit.mjs";

const VID = /^[A-Za-z0-9_-]{8,40}$/, MAX_LIST = 50, MAX_STEPS = 60;
const kept = new Map();
export const forgetDays = () => kept.clear();   // for tests

async function query(input, max = Infinity) {
  const items = [];
  let start;
  do { const page = await db.send(new QueryCommand({ TableName: SIGNALS_TABLE, ...input, ExclusiveStartKey: start })); items.push(...(page.Items || [])); start = page.LastEvaluatedKey; } while (start && items.length < max);
  return items;
}
async function dayRows(d) {
  if (kept.has(d)) return kept.get(d);
  const rows = (await query({ KeyConditionExpression: "pk = :p", ExpressionAttributeValues: { ":p": `DAY#${d}` }, ProjectionExpression: "sk, #n", ExpressionAttributeNames: { "#n": "n" } })).map((r) => [String(r.sk), Number(r.n) || 0]);
  if (d < day(Date.now() - DAY)) kept.set(d, rows);
  return rows;
}
const add = (map, key, n) => map.set(key, (map.get(key) || 0) + n);
// one period: { kind: Map(value, n) }, and visits and views for each day
async function period(dates) {
  const by = {}, days = await each(dates, 12, dayRows);
  const perDay = days.map((rows, i) => {
    const out = { day: dates[i], visits: 0, views: 0 };
    for (const [sk, n] of rows) {
      const cut = sk.indexOf("#"), kind = sk.slice(0, cut), value = sk.slice(cut + 1);
      if (cut < 1) continue;
      add((by[kind] ||= new Map()), value, n);
      if (kind === "visit") out.visits += n;
      if (kind === "view") out.views += n;
    }
    return out;
  });
  return { by, perDay };
}
const total = (map) => [...(map || new Map()).values()].reduce((a, n) => a + n, 0);
let names;
export const countryName = (id) => { if (id === "ZZ") return "Not known"; if (!/^[A-Z]{2}$/.test(id)) return id === "other" ? "Elsewhere" : id || "Not known"; try { names ||= new Intl.DisplayNames(["en"], { type: "region" }); return names.of(id) || id; } catch { return id; } };
export const DEVICES = { phone: "Phone", tablet: "Tablet", computer: "Computer" };
// The same names as in services/api/src/signals.mjs, which this function is not published with. A test keeps them equal.
export const ACTION_NAMES = {
  // the site: things done
  join: "Joined the list", contact: "Sent the contact form", idea: "Sent an idea", note: "Pinned a note", score: "Saved a score", vote: "Voted on the roadmap",
  // the site: buttons and links
  join_open: "Pressed Join", open_app: "Opened the app", open_guest: "Looked around as a guest", idea_open: "Opened the idea form", share: "Pressed Share", share_linkedin: "Shared on LinkedIn", share_x: "Shared on X", share_whatsapp: "Shared on WhatsApp",
  share_telegram: "Shared on Telegram", share_reddit: "Shared on Reddit", share_facebook: "Shared on Facebook", share_email: "Shared by email", share_copy: "Copied the link",
  film_play: "Watched the film", film_pause: "Paused the film", game_start: "Started the game", video_play: "Played a video",
  blog_open: "Opened a post", blog_end: "Read a post to the end", card_open: "Opened a roadmap card", ad_click: "Pressed our own banner", rss: "Opened the feed",
  out_github: "Went to GitHub", out_link: "Went to another site", email_link: "Pressed an email address", app_open: "Went to the app",
  // the app: things done, never what they were done to
  signed_in: "Signed in", entry_added: "Wrote an entry", entry_edited: "Edited an entry", voice_used: "Spoke an entry", company_saved: "Saved a company", project_saved: "Saved a project",
  skill_saved: "Saved a skill", job_saved: "Saved a job", resume_imported: "Imported a resume", resume_created: "Made a resume", resume_printed: "Printed a resume",
  website_published: "Published their page", doc_saved: "Saved a document", file_uploaded: "Uploaded a file", search_used: "Searched", ask_sent: "Asked their log", goal_saved: "Saved a goal",
  watch_saved: "Followed a company", prepare_opened: "Prepared for an interview", support_sent: "Wrote to support", data_exported: "Downloaded their data",
};
const regionName = (id) => { const cut = id.indexOf("/"); return cut < 0 ? id : `${id.slice(cut + 1)}, ${countryName(id.slice(0, cut))}`; };
const top = (now, before, name = (x) => x) => [...(now || new Map())].map(([id, n]) => ({ id, name: name(id), n, before: before?.get(id) || 0 })).sort((a, b) => b.n - a.n || a.id.localeCompare(b.id)).slice(0, MAX_LIST);
const datesOf = (n, back = 0) => Array.from({ length: n }, (_, i) => day(Date.now() - (n - 1 - i + back) * DAY));

export async function signals(q) {
  const n = rangeOf(q), dates = datesOf(n), earlier = datesOf(n, n);
  const read = await soft("signals", async () => { const [a, b] = await Promise.all([period(dates), period(earlier)]); return { a, b }; });
  const none = { by: {}, perDay: [] }, a = read?.a || none, b = read?.b || none, sums = (p) => ({ visits: total(p.by.visit), views: total(p.by.view), actions: total(p.by.action) });
  const list = (kind, name) => top(a.by[kind], b.by[kind], name);
  const hours = Array.from({ length: 24 }, (_, h) => a.by.hour?.get(String(h).padStart(2, "0")) || 0);
  const steps = [...(a.by.step || new Map())].filter(([k]) => k.includes(">")).map(([k, x]) => ({ from: k.slice(0, k.indexOf(">")), to: k.slice(k.indexOf(">") + 1), n: x })).sort((x, y) => y.n - x.n).slice(0, MAX_STEPS);
  return ok({ ready: Object.keys(a.by).length + Object.keys(b.by).length > 0, days: n, from: dates[0], to: dates[n - 1], totals: sums(a), before: sums(b),
    perDay: dates.map((d, i) => ({ day: d, visits: a.perDay[i]?.visits || 0, views: a.perDay[i]?.views || 0, before: b.perDay[i]?.visits || 0 })),
    sources: list("from"), countries: list("country", countryName), regions: list("region", regionName), devices: list("device", (d) => DEVICES[d] || d), pages: list("view"), enters: list("enter"), exits: list("exit"), actions: list("action", (id) => ACTION_NAMES[id] || id), hours, steps });
}

// ---- The visits of people who allowed it ----
const short = (vid) => vid.slice(0, 6);   // enough to tell two visitors apart on the page
/** The visits of these visitor ids, newest first: [{ id, visitor, at, site, secs, country, region, device, from, steps }]. */
export async function visitsOf(vids, { since = "", rows = 300 } = {}) {
  const lists = await each([...new Set(vids)].filter((v) => VID.test(v)), 10, async (vid) => {
    const items = await query({ KeyConditionExpression: "pk = :p", ExpressionAttributeValues: { ":p": `V#${vid}` }, ScanIndexForward: false, Limit: rows }, rows);
    const about = items.find((r) => r.sk === "ABOUT") || {}, visits = new Map();
    for (const r of items) {
      if (r.sk === "ABOUT") continue;
      const at = String(r.sk).split("#")[0], id = String(r.visit || at.slice(0, 10));
      if (!visits.has(id)) visits.set(id, []);
      visits.get(id).push({ at, type: r.type === "action" ? "action" : "view", page: String(r.page || ""), name: String(r.name || ""), secs: Number(r.secs) || 0, site: r.site === "app" ? "app" : "web" });
    }
    return [...visits].map(([id, all]) => {
      const steps = all.sort((x, y) => x.at.localeCompare(y.at));
      return { id, visitor: short(vid), vid, at: steps[0].at, site: steps[0].site, secs: steps.reduce((t, s) => t + s.secs, 0), country: about.country || "", region: about.region || "", device: about.device || "", from: about.from || "", steps: steps.slice(0, 60).map(({ site, ...s }) => s) };
    });
  });
  return lists.flat().filter((v) => v.at >= since).sort((x, y) => y.at.localeCompare(x.at));
}
/** Deletes everything kept about these visitor ids. Gives how many rows went. */
export async function forgetVisitors(vids) {
  let n = 0;
  for (const vid of [...new Set(vids)].filter((v) => VID.test(v))) {
    const keys = await query({ KeyConditionExpression: "pk = :p", ExpressionAttributeValues: { ":p": `V#${vid}` }, ProjectionExpression: "pk, sk" });
    for (let i = 0; i < keys.length; i += 25) {
      let ask = keys.slice(i, i + 25).map(({ pk, sk }) => ({ DeleteRequest: { Key: { pk, sk } } }));
      for (let tries = 0; ask.length; tries++) {
        if (tries > 6) throw new Error("could not delete every visit");
        if (tries) await new Promise((r) => setTimeout(r, 50 * 2 ** tries));
        ask = (await db.send(new BatchWriteCommand({ RequestItems: { [SIGNALS_TABLE]: ask } }))).UnprocessedItems?.[SIGNALS_TABLE] || [];
      }
    }
    n += keys.length;
  }
  return n;
}

const MAX_PEOPLE = 60, MAX_VISITS = 100;
/** Recent visits. `people`: everyone, merged (users.mjs). */
export async function signalsJourneys(q, people) {
  const n = rangeOf(q), since = day(Date.now() - n * DAY), who = new Map();
  const linked = people.filter((p) => p.visitors.length).sort((a, b) => String(b.lastSeenAt || b.joined).localeCompare(String(a.lastSeenAt || a.joined))).slice(0, MAX_PEOPLE);
  for (const p of linked) for (const v of p.visitors) who.set(v, { email: p.email, name: p.name });
  const read = await soft("visits", () => visitsOf([...who.keys()], { since, rows: 120 }));
  return ok({ ready: !!read && read.length > 0, linkedOnly: true, visits: (read || []).slice(0, MAX_VISITS).map(({ vid, ...v }) => ({ ...v, person: who.get(vid) || null })) });
}

// the action that says the join form was seen or started, whatever it is called in the fixed list
const FORM = /^(join|signup|subscribe|form)[-_]?(form)?[-_]?(open|seen|see|start|focus|view)$/;
/** From a visit to an open app. `people` gives when each of the later steps happened. */
export async function signalsFunnel(q, people) {
  const n = rangeOf(q), dates = datesOf(n), since = dates[0];
  const read = await soft("signals", () => period(dates));
  const within = (t) => typeof t === "string" && t.slice(0, 10) >= since, count = (f) => people.filter((p) => within(f(p))).length;
  const form = [...(read?.by.action || new Map())].filter(([k]) => FORM.test(k)).reduce((a, [, x]) => a + x, 0);
  const steps = [{ id: "visit", name: "Visited the site", n: read ? total(read.by.visit) : null }, ...(form ? [{ id: "form", name: "Started the join form", n: form }] : []),
    { id: "joined", name: "Joined the list", n: count((p) => p.joinedList) }, { id: "account", name: "Got an account", n: count((p) => p.accountMade) }, { id: "opened", name: "Opened the app", n: count((p) => p.openedAt) }];
  return ok({ ready: !!read && total(read.by.visit) > 0, days: n, steps: steps.map((s, i) => ({ ...s, share: i && steps[i - 1].n && s.n !== null ? Math.min(1, s.n / steps[i - 1].n) : null })) });
}
