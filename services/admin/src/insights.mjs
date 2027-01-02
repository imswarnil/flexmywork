// Insights: what the tools we use know, read into one page of the console. Only reading, only numbers, and each tool on its own: one without
// a key says so, one that fails says why, and the others still show.
//
//   Google Search    what people searched for when Google showed us, and whether they pressed (Search Console API)
//   Google Analytics visitors who pressed Allow: how they came, where they landed, who is here now (Analytics Data API)
//   PostHog          what is done on the site and in the app, by the names of our own events
//
// Keys are in this function's settings only (scripts/set-insights-keys.sh). Google's is a service account that may read and nothing else;
// PostHog's is a personal key with the one right to run a query. Answers are kept for an hour, because Google counts how often it is asked.
import { createPrivateKey, createSign } from "node:crypto";
import { GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { TABLE, DAY, db, ok, day, rangeOf, soft } from "./kit.mjs";

const HOUR = 3600000, WAIT = 9000, SCOPES = "https://www.googleapis.com/auth/webmasters.readonly https://www.googleapis.com/auth/analytics.readonly";
const env = () => ({
  google: process.env.INSIGHTS_GOOGLE || "", site: process.env.INSIGHTS_SEARCH_SITE || "sc-domain:flexmywork.com", property: process.env.INSIGHTS_GA_PROPERTY || "",
  posthog: process.env.INSIGHTS_POSTHOG_KEY || "", project: process.env.INSIGHTS_POSTHOG_PROJECT || "",
});
class Failed extends Error { constructor(status) { super(`status ${status}`); this.name = "Failed"; this.status = status; } }
const WHY = (who) => ({ 400: `${who} did not understand the question. The address of the site or the number of the property may be wrong.`, 401: `${who} did not accept the key. Make a new one and set it again.`, 403: who === "PostHog" ? "The key works, but it may not ask. It needs one right: query, read." : `The key works, but it may not read this yet. Add the reader to ${who}, and switch its API on.`,
  404: `${who} does not know this site, property or project.`, 429: `${who} was asked too often. Try again in an hour.` });
const why = (who, err) => WHY(who)[err?.status] || `${who} did not answer. Try again in a few minutes.`;

const post = async (url, body, headers = {}) => {
  const form = body instanceof URLSearchParams;
  const res = await fetch(url, { method: "POST", redirect: "error", signal: AbortSignal.timeout(WAIT), headers: { "content-type": form ? "application/x-www-form-urlencoded" : "application/json", ...headers }, body: form ? body.toString() : JSON.stringify(body) });
  if (!res.ok) throw new Failed(res.status);
  return res.json();
};

// ---- Google: a service account signs its own request for an hour's pass ----
let pass = null;
const b64 = (x) => Buffer.from(typeof x === "string" ? x : JSON.stringify(x)).toString("base64url");
export const readerOf = (key) => { try { const j = JSON.parse(Buffer.from(key, "base64").toString("utf8")); return j.client_email && j.private_key ? j : null; } catch { return null; } };
async function googlePass(key) {
  const who = readerOf(key), now = Math.floor(Date.now() / 1000);
  if (!who) throw new Failed(401);
  if (pass && pass.who === who.client_email && pass.until > now + 60) return pass.token;
  const head = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({ iss: who.client_email, scope: SCOPES, aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 })}`;
  const proof = createSign("RSA-SHA256").update(head).sign(createPrivateKey(who.private_key)).toString("base64url");
  let out;
  try { out = await post("https://oauth2.googleapis.com/token", new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${proof}` })); }
  catch (err) { throw err?.status === 400 ? new Failed(401) : err; }   // it calls a key it does not know a bad request
  pass = { who: who.client_email, token: out.access_token, until: now + (out.expires_in || 3600) };
  return pass.token;
}

const windowOf = (n) => { const today = Date.now(); return { dates: Array.from({ length: n }, (_, i) => day(today - (n - 1 - i) * DAY)), from: day(today - (n - 1) * DAY), to: day(today), wasFrom: day(today - (2 * n - 1) * DAY), wasTo: day(today - n * DAY) }; };
const round = (n, d = 1) => Math.round((Number(n) || 0) * 10 ** d) / 10 ** d;

// ---- Google Search ----
const sum = (rows) => { const clicks = rows.reduce((a, r) => a + (r.clicks || 0), 0), impressions = rows.reduce((a, r) => a + (r.impressions || 0), 0); return { clicks, impressions, ctr: impressions ? round(clicks / impressions * 100) : 0, position: impressions ? round(rows.reduce((a, r) => a + (r.position || 0) * (r.impressions || 0), 0) / impressions) : 0 }; };
const found = (r) => ({ id: String(r.keys?.[0] ?? "").slice(0, 300), clicks: r.clicks || 0, impressions: r.impressions || 0, ctr: round((r.ctr || 0) * 100), position: round(r.position) });
/** Where a little work would bring the most visits, by fixed rules: nearly on the first page, and seen a lot but hardly pressed. */
export function chances(queries, pages) {
  const near = queries.filter((q) => q.impressions >= 10 && q.position > 3.5 && q.position <= 20).sort((a, b) => b.impressions - a.impressions).slice(0, 5).map((q) => ({ kind: "near", ...q }));
  const quiet = pages.filter((p) => p.impressions >= 50 && p.position <= 10 && p.ctr < 2).sort((a, b) => b.impressions - a.impressions).slice(0, 3).map((p) => ({ kind: "quiet", ...p }));
  return [...near, ...quiet];
}
async function search(n, e) {
  const w = windowOf(n), token = await googlePass(e.google), url = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(e.site)}/searchAnalytics/query`;
  const ask = async (dimension, rowLimit = 25, from = w.from, to = w.to) => (await post(url, { startDate: from, endDate: to, dimensions: [dimension], rowLimit, dataState: "all" }, { authorization: `Bearer ${token}` })).rows || [];
  const [dates, was, queries, pages, countries, devices] = await Promise.all([ask("date", n), ask("date", n, w.wasFrom, w.wasTo), ask("query", 100), ask("page", 50), ask("country", 12), ask("device", 5)]);
  const by = new Map(dates.map((r) => [r.keys[0], r])), q = queries.map(found), p = pages.map(found);
  return { days: w.dates.map((d) => ({ day: d, clicks: by.get(d)?.clicks || 0, impressions: by.get(d)?.impressions || 0 })), total: sum(dates), before: sum(was), queries: q.slice(0, 25), pages: p.slice(0, 15), countries: countries.map(found), devices: devices.map(found), chances: chances(q, p) };
}

// ---- Google Analytics ----
async function analytics(n, e) {
  const w = windowOf(n), token = await googlePass(e.google), base = `https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(e.property)}`, auth = { authorization: `Bearer ${token}` };
  const names = (list) => list.map((name) => ({ name })), now = { startDate: w.from, endDate: w.to }, metrics = names(["activeUsers", "sessions", "screenPageViews", "engagementRate"]);
  const top = (dimension, limit = 10) => ({ dateRanges: [now], dimensions: names([dimension]), metrics: names(["sessions", "activeUsers"]), orderBys: [{ desc: true, metric: { metricName: "sessions" } }], limit: String(limit) });
  const [out, live] = await Promise.all([
    post(`${base}:batchRunReports`, { requests: [{ dateRanges: [now], dimensions: names(["date"]), metrics, limit: "100" }, { dateRanges: [now, { startDate: w.wasFrom, endDate: w.wasTo }], metrics }, top("sessionDefaultChannelGroup"), top("sessionSource", 12), top("landingPage", 12)] }, auth),
    soft("insights live", () => post(`${base}:runRealtimeReport`, { metrics: names(["activeUsers"]) }, auth)),
  ]);
  const [dates, totals, channels, sources, landings] = (out.reports || []).map((r) => r.rows || []), val = (r, i) => Number(r?.metricValues?.[i]?.value) || 0;
  const by = new Map((dates || []).map((r) => [r.dimensionValues[0].value.replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3"), r]));
  const all = (name) => { const r = (totals || []).find((x) => x.dimensionValues?.at(-1)?.value === name); return { people: val(r, 0), visits: val(r, 1), views: val(r, 2), engaged: round(val(r, 3) * 100) }; };
  const list = (rows) => (rows || []).map((r) => ({ id: String(r.dimensionValues?.[0]?.value || "").slice(0, 200), n: val(r, 0), people: val(r, 1) }));
  return { now: live ? val(live.rows?.[0], 0) : null, days: w.dates.map((d) => ({ day: d, people: val(by.get(d), 0), visits: val(by.get(d), 1), views: val(by.get(d), 2) })), total: all("date_range_0"), before: all("date_range_1"), channels: list(channels), sources: list(sources), landings: list(landings) };
}

// ---- PostHog ----
async function events(n, e) {
  const w = windowOf(n), ask = async (query) => (await post(`https://us.posthog.com/api/projects/${encodeURIComponent(e.project)}/query/`, { query: { kind: "HogQLQuery", query } }, { authorization: `Bearer ${e.posthog}` })).results || [];
  const since = `timestamp >= toDateTime('${w.from} 00:00:00')`;   // a date we made ourselves, never one that was sent
  const [dates, names] = await Promise.all([ask(`SELECT toDate(timestamp) AS day, count() AS n, uniq(distinct_id) AS people FROM events WHERE ${since} GROUP BY day ORDER BY day LIMIT 100`), ask(`SELECT event, count() AS n, uniq(distinct_id) AS people FROM events WHERE ${since} GROUP BY event ORDER BY n DESC LIMIT 30`)]);
  const by = new Map(dates.map((r) => [String(r[0]).slice(0, 10), r]));
  return { days: w.dates.map((d) => ({ day: d, n: Number(by.get(d)?.[1]) || 0, people: Number(by.get(d)?.[2]) || 0 })), events: names.map((r) => ({ id: String(r[0]).slice(0, 120), n: Number(r[1]) || 0, people: Number(r[2]) || 0 })) };
}

const SOURCES = [
  ["search", "Google Search", (e) => !!e.google, search],
  ["analytics", "Google Analytics", (e) => !!e.google && !!e.property, analytics],
  ["events", "PostHog", (e) => !!e.posthog && !!e.project, events],
];
/** `fresh=1` asks again, but not more than once a minute. */
export async function insights(q) {
  const n = rangeOf(q), e = env(), key = `#admin#insights#${n}`, on = SOURCES.filter(([, , has]) => has(e)).map(([id]) => id).join(" ");
  const reader = readerOf(e.google)?.client_email || "", age = q?.fresh === "1" ? 60000 : HOUR;
  const kept = on ? (await soft("insights kept", () => db.send(new GetCommand({ TableName: TABLE, Key: { email: key } }))))?.Item : null;
  if (kept?.on === on && Date.now() - Date.parse(kept.at) < age) return ok({ days: n, at: kept.at, reader, site: e.site, ...kept.data });
  const data = Object.fromEntries(await Promise.all(SOURCES.map(async ([id, name, has, read]) => {
    if (!has(e)) return [id, { state: "off" }];
    try { return [id, { state: "on", ...(await read(n, e)) }]; }
    catch (err) { console.error("insights error", id, err?.status || err?.name || "error"); return [id, { state: "failed", why: why(name, err) }]; }
  })));
  const at = new Date().toISOString();
  if (on && !Object.values(data).some((s) => s.state === "failed"))
    await soft("keep insights", () => db.send(new UpdateCommand({ TableName: TABLE, Key: { email: key }, UpdateExpression: "SET #d = :d, #a = :a, #o = :o", ExpressionAttributeNames: { "#d": "data", "#a": "at", "#o": "on" }, ExpressionAttributeValues: { ":d": data, ":a": at, ":o": on } })));
  return ok({ days: n, at, reader, site: e.site, ...data });
}
