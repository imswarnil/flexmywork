// The insights page: what the tools answer becomes one page, a tool without a key or with a problem never takes the others down, and no key gets out.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createVerify, generateKeyPairSync } from "node:crypto";
import { GET, reset, logged, get, LIST, strangers, handler } from "./fake.mjs";
import { chances } from "../src/insights.mjs";

const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const KEY = Buffer.from(JSON.stringify({ client_email: "reader@project.iam.example.com", private_key: privateKey.export({ type: "pkcs8", format: "pem" }) })).toString("base64");
const today = new Date().toISOString().slice(0, 10), row = (k, clicks, impressions, position) => ({ keys: [k], clicks, impressions, ctr: clicks / impressions, position });
const asked = []; let broken = {};
const answer = (o, status = 200) => ({ ok: status === 200, status, json: async () => o });
globalThis.fetch.mock.mockImplementation(async (url, init) => {
  const u = String(url); asked.push([u, init]);
  for (const [part, status] of Object.entries(broken)) if (u.includes(part)) { if (status === "gone") throw new TypeError("fetch failed"); return answer({}, status); }
  if (u.startsWith("https://oauth2.googleapis.com/token")) {
    const [h, p, s] = new URLSearchParams(init.body).get("assertion").split("."), c = JSON.parse(Buffer.from(p, "base64url"));
    assert.ok(createVerify("RSA-SHA256").update(`${h}.${p}`).verify(publicKey, Buffer.from(s, "base64url")), "the request is signed by the reader");
    assert.ok(c.scope.split(" ").every((x) => x.endsWith(".readonly")) && c.iss === "reader@project.iam.example.com");
    return answer({ access_token: "pass", expires_in: 3600 });
  }
  const body = JSON.parse(init.body);
  if (u.includes("searchAnalytics")) { assert.equal(init.headers.authorization, "Bearer pass"); const d = body.dimensions[0], now = body.endDate === today;
    return answer({ rows: d === "date" ? (now ? [row(today, 6, 200, 8)] : [row(body.startDate, 3, 100, 12)]) : d === "query" ? [row("work log app", 1, 90, 6.2), row("flexmywork", 5, 6, 1)] : d === "page" ? [row("https://flexmywork.com/guides", 0, 80, 7)] : [] }); }
  if (u.includes(":batchRunReports")) { const r = (dims, ...v) => ({ dimensionValues: dims.map((value) => ({ value })), metricValues: v.map((x) => ({ value: String(x) })) });
    return answer({ reports: [{ rows: [r([today.replace(/-/g, "")], 4, 5, 9, 0.5)] }, { rows: [r(["date_range_0"], 4, 5, 9, 0.512), r(["date_range_1"], 2, 2, 3, 0.4)] }, { rows: [r(["Organic Search"], 3, 2)] }, {}, { rows: [r(["/"], 4, 3)] }] }); }
  if (u.includes(":runRealtimeReport")) return answer({ rows: [{ metricValues: [{ value: "2" }] }] });
  if (u.includes("posthog.com")) { assert.equal(init.headers.authorization, "Bearer phx_secret"); return answer({ results: body.query.query.includes("toDate(timestamp)") ? [[today, 12, 3]] : [["entry added", 9, 2]] }); }
  throw new Error(`asked somebody else: ${u}`);
});
const ON = { INSIGHTS_GOOGLE: KEY, INSIGHTS_GA_PROPERTY: "123", INSIGHTS_POSTHOG_KEY: "phx_secret", INSIGHTS_POSTHOG_PROJECT: "42" };
const settings = (o) => { for (const k of Object.keys(ON)) delete process.env[k]; Object.assign(process.env, o); };
beforeEach(() => { reset(); asked.length = 0; broken = {}; settings(ON); });

test("everything on one page, and the second look asks nobody", async () => {
  const d = await GET("insights?days=7");
  assert.deepEqual([d.status, d.search.state, d.analytics.state, d.events.state], [200, "on", "on", "on"]);
  assert.deepEqual([d.search.total, d.search.before.clicks, d.search.days.length, d.search.days.at(-1)], [{ clicks: 6, impressions: 200, ctr: 3, position: 8 }, 3, 7, { day: today, clicks: 6, impressions: 200 }]);
  assert.deepEqual([d.analytics.now, d.analytics.total, d.analytics.before.people, d.analytics.days.at(-1).views, d.analytics.sources], [2, { people: 4, visits: 5, views: 9, engaged: 51.2 }, 2, 9, []]);
  assert.deepEqual([d.events.events, d.events.days.at(-1)], [[{ id: "entry added", n: 9, people: 2 }], { day: today, n: 12, people: 3 }]);
  assert.deepEqual(d.search.chances.map((c) => [c.kind, c.id]), [["near", "work log app"], ["quiet", "https://flexmywork.com/guides"]]);
  const n = asked.length; assert.equal((await GET("insights?days=7")).at, d.at); assert.equal(asked.length, n, "kept for an hour");
  await GET("insights?days=7&fresh=1"); assert.equal(asked.length, n, "asked again at most once a minute");
});
test("without keys it says so and asks nobody; one that fails leaves the others", async () => {
  settings({}); let d = await GET("insights"); assert.deepEqual([d.search.state, d.analytics.state, d.events.state, asked.length, d.reader], ["off", "off", "off", 0, ""]);
  settings(ON); broken = { searchAnalytics: 403, "posthog.com": "gone" }; d = await GET("insights");
  assert.deepEqual([d.search.state, d.analytics.state, d.events.state], ["failed", "on", "failed"]);
  assert.match(d.search.why, /may not read this yet/); assert.match(d.events.why, /did not answer/); assert.equal(d.reader, "reader@project.iam.example.com");
  assert.equal(get(LIST, "#admin#insights#30"), undefined, "an answer with a hole in it is not kept");
  settings({ INSIGHTS_GOOGLE: "nonsense" }); assert.match((await GET("insights")).search.why, /did not accept the key/);
});
test("no key is ever answered or logged, and only the owner may look", async () => {
  broken = { "oauth2.googleapis.com": 400 }; const out = JSON.stringify(await GET("insights?days=14"));
  for (const secret of ["phx_secret", "PRIVATE KEY", KEY.slice(0, 40)]) assert.ok(!out.includes(secret) && !logged.join("\n").includes(secret));
  for (const t of Object.values(strangers())) assert.equal((await GET("insights", t)).status, 401);
});
test("chances follow fixed rules", () => {
  const q = (id, impressions, position, ctr = 1) => ({ id, clicks: 0, impressions, ctr, position });
  assert.deepEqual(chances([q("first already", 500, 2), q("close", 40, 9), q("far", 500, 45), q("rare", 4, 8)], [q("/a", 400, 5, 0.5), q("/b", 400, 5, 6)]).map((c) => c.id), ["close", "/a"]);
});
