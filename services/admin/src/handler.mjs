// Flexmywork admin API. One Lambda behind admin.flexmywork.com/api/*, for the owner and admins only.
//
// Every request must carry a sign-in token made for the admin page, in the `x-fmw-token` header
// (CloudFront replaces `Authorization` with its own signature). The token's signature, issuer, audience,
// expiry AND group are checked here on every call: the page is never trusted.
//
//   GET  /overview      numbers for the first screen
//   GET  /newsletter    the list as counts: by status, topic, label, source and day. No addresses.
//   GET  /email         the email switches, the journeys and what triggers them, today's sending
//   POST /email         { key: emails | welcome | contactNotice, on }   start or stop
//   GET  /messages      what people sent through the contact form (the only place an address is returned:
//   POST /message       { id, status: new | done }                      you need it to answer them)
//   GET  /wall          every note on the wall
//   POST /wall-remove   { id }                                          take one note down
//   GET  /projects, POST /project-decide { id, sentAt, do, reason }     projects people want on the board: approve, refuse, hide (projects.mjs)
//   GET  /people, POST /person, /person-remove                          the list as a table: edit, unsubscribe, delete
//   GET  /campaigns, POST /campaign, -preview, -test, -send, -remove    write a newsletter, pick who gets it, send it
//   POST /message-reply { id, text, done? }, /message-preview           answer a message from admin@flexmywork.com; `done` closes it
//   GET  /signin-email, POST /signin-email, -test                       the email that carries the sign-in code (signin.mjs)
//   GET  /content, POST /content                                        the roadmap and changelog shown on the site
//   GET  /media, POST /upload                                           pictures, kept at flexmywork.com/media/
//   GET  /posts, POST /post-read, /post, /post-preview, /post-remove   blog posts written here (blog.mjs)
//   POST /post-import { slug }                                          move a post that is a file in the repository into the console
//   GET  /templates, POST /template, -preview, -test                    the emails we send by ourselves: words, preview, a test to you
//   GET  /support, POST /support-thread, -reply, -close                 what people write from inside the app, and our answers (support.mjs)
//   POST /site-rebuild                                                  ask for the site to be built now
//   GET  /usage         how much of each service was used in the last 30 days
//   GET  /app-usage     sign-ins, people active and feature use in the app, per day. Numbers only (appusage.mjs)
//   GET  /accounts, POST /account-invite, -disable, -enable, -remove    the people who can sign in (accounts.mjs)
//   POST /search { q }  a few results of each kind, from what the pages above already show (search.mjs)
//   GET  /insights      what Google Search, Google Analytics and PostHog know, read only (insights.mjs). Kept for an hour
//   GET  /costs         this month's bill by service, and last month's, against the budget (kept for 12 hours)
//   GET  /overview?days=7|14|30|90   the same first screen over a chosen number of days, beside the days before them
//   GET  /health?days=  each function's calls, errors and speed, and the site's failed requests
//   GET  /activity      what was done in the console, newest first (activity.mjs). Actions and times only
//   POST /person-read { email }, /people-bulk, /people-export (owner only), /people-saved   one user's history, many users at once, the list as a file, saved filters
//   POST /campaign-audience, /campaign-report { id }, /campaign-archive { id, on }          how many would get it, what is known of one that went out, the archive
//   POST /post-live { slug }                                            whether the live site shows a post yet
//   POST /media-alt { url, alt }, /media-remove { url, force? }         the words of a picture, and deleting one
//
// Every route added since, with what it takes and gives, is in API.md beside this folder: users and one person (users.mjs, onetoone.mjs),
// cases and saved answers (cases.mjs), visits (signals.mjs), templates and pieces (templates.mjs), email journeys and their timer (journeys.mjs),
// one card at a time and the calendar (roadmap.mjs), outreach (leads.mjs), the planning board (planning.mjs) and find (find.mjs).
//
// One caller is not a person: the timer that moves journeys on. It is known by the exact shape of what it sends (journeys.mjs, isTimer).
// A call from the web always carries requestContext, so it can never be taken for the timer.
//
// This function has its own role (infra/admin-api-role-policy.json). It can send email only from our
// domain, and cannot read anyone's work log. The parts that change things are in manage.mjs. Status codes: never 403 or 404, which CloudFront turns into a page.
import { DynamoDBClient, DescribeTableCommand } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, QueryCommand, ScanCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { SESv2Client, GetAccountCommand } from "@aws-sdk/client-sesv2";
import { CloudWatchClient, GetMetricDataCommand } from "@aws-sdk/client-cloudwatch";
import { CostExplorerClient, GetCostAndUsageCommand, GetCostForecastCommand } from "@aws-sdk/client-cost-explorer";
import { BudgetsClient, DescribeBudgetCommand } from "@aws-sdk/client-budgets";
import { CognitoIdentityProviderClient, DescribeUserPoolCommand } from "@aws-sdk/client-cognito-identity-provider";
import { createHash } from "node:crypto";
import { checkToken, ADMIN_CLIENT } from "../../api/src/token.mjs";
import { TOPICS, ALL_TOPICS } from "../../api/src/topics.mjs";
import { VOTE_IDS } from "../../api/src/board.mjs";
import * as manage from "./manage.mjs";
import * as blog from "./blog.mjs";
import * as accounts from "./accounts.mjs";
import { appUsage } from "./appusage.mjs";
import { insights } from "./insights.mjs";
import { makeSearch } from "./search.mjs";
import * as support from "./support.mjs";
import * as projects from "./projects.mjs";
import * as signin from "./signin.mjs";
import * as activity from "./activity.mjs";
import * as users from "./users.mjs";
import * as letters from "./onetoone.mjs";
import { ownerRead, ownerWrite } from "./letter.mjs";
import * as cases from "./cases.mjs";
import * as visits from "./signals.mjs";
import * as templates from "./templates.mjs";
import * as flows from "./journeys.mjs";
import * as roadmap from "./roadmap.mjs";
import * as leads from "./leads.mjs";
import * as planning from "./planning.mjs";
import { makeFind } from "./find.mjs";
import { SIGNALS_TABLE, SUPPORT_TABLE } from "./kit.mjs";

const TABLE = process.env.TABLE_NAME || "flexmywork-newsletter";
const CONTACT_TABLE = process.env.CONTACT_TABLE || "flexmywork-contact";
const ACCOUNT = process.env.ACCOUNT_ID || "424052746059";
const BUDGET = process.env.BUDGET_NAME || "flexmywork-monthly";
const POOL = process.env.POOL_ID || "ap-south-1_UdlcFcDxy";
const SITE_DISTRIBUTION = process.env.SITE_DISTRIBUTION || "E3NYV6QR2SS78M";
const HEALTH = [["flexmywork-subscribe", "The site's API"], ["flexmywork-admin-api", "This console's API"], ["flexmywork-app-api", "The app's API"], ["flexmywork-app-connector", "The Claude connector"], ["flexmywork-billing", "Payments"]];
const FUNCTIONS = HEALTH.map(([name]) => name);
const RANGES = [7, 14, 30, 90];
const rangeOf = (q) => (RANGES.includes(Number(q?.days)) ? Number(q.days) : 30);
const GROUPS = ["owner", "admin"];
const COST_HOURS = 12;   // each look at the bill costs a cent, so it is kept
const MAX_BODY = 32 * 1024, MAX_POST = 96 * 1024, MAX_LONG = 256 * 1024, MAX_UPLOAD = 5.5 * 1024 * 1024;   // a file travels as text, a third larger than it is, and the function takes 6 MB in all
const LIMIT = { upload: MAX_UPLOAD, content: MAX_LONG, answers: MAX_LONG, ...Object.fromEntries(["post", "post-preview", "signin-email", "signin-email-test", "template-save", "template-look", "template-try", "person-email", "person-email-preview", "case-reply", "case-preview"].map((r) => [r, MAX_POST])) };

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });
const raw = new DynamoDBClient({});
const ses = new SESv2Client({});
const watch = new CloudWatchClient({});
const watchGlobal = new CloudWatchClient({ region: "us-east-1" });   // CloudFront reports there
const bill = new CostExplorerClient({ region: "us-east-1" });
const budgets = new BudgetsClient({ region: "us-east-1" });
const pool = new CognitoIdentityProviderClient({});

const json = (statusCode, obj) => ({
  statusCode,
  headers: { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" },
  body: JSON.stringify(obj),
});
const day = (ms) => new Date(ms).toISOString().slice(0, 10);
const tally = (map, key) => { if (key) map[key] = (map[key] || 0) + 1; };
// a part that fails gives null, and the rest of the screen still loads
const soft = async (name, fn) => { try { return await fn(); } catch (err) { console.error(`${name} error`, err?.name || "error"); return null; } };
const row = async (key) => (await db.send(new GetCommand({ TableName: TABLE, Key: { email: key } }))).Item || {};

async function scanAll(input) {
  const items = [];
  let start;
  do {
    const page = await db.send(new ScanCommand({ ...input, ExclusiveStartKey: start }));
    items.push(...(page.Items || []));
    start = page.LastEvaluatedKey;
  } while (start);
  return items;
}

// The list as numbers. The address is not asked for, so it cannot leak from here.
async function people(n = 30) {
  const items = await scanAll({
    TableName: TABLE,
    ProjectionExpression: "#s, topics, #g, createdAt, #src, wall, welcomeSentAt, unsubscribedAt",
    FilterExpression: "attribute_exists(#s) AND NOT begins_with(email, :h)",   // rows without a status are counters, and a key that starts with # is a post or a setting: neither is a person
    ExpressionAttributeNames: { "#s": "status", "#g": "segments", "#src": "source" }, ExpressionAttributeValues: { ":h": "#" },
  });
  const out = { active: 0, unsubscribed: 0, welcomed: 0, notes: 0, byTopic: {}, bySegment: {}, bySource: {}, days: [], lastWelcomeAt: null };
  const joined = {}, left = {};
  for (const p of items) {
    if (p.status === "none") continue;   // someone we know who never joined the list
    if (p.status === "active") {
      out.active += 1;
      for (const t of p.topics || ALL_TOPICS) tally(out.byTopic, t);
      for (const g of p.segments || []) tally(out.bySegment, g);
    } else out.unsubscribed += 1;
    if (p.welcomeSentAt) { out.welcomed += 1; if (String(p.welcomeSentAt) > String(out.lastWelcomeAt || "") && /^\d{4}-/.test(p.welcomeSentAt)) out.lastWelcomeAt = p.welcomeSentAt; }
    if (p.wall) out.notes += 1;
    tally(out.bySource, p.source || "landing");
    tally(joined, String(p.createdAt || "").slice(0, 10));
    tally(left, String(p.unsubscribedAt || "").slice(0, 10));
  }
  for (let i = n - 1; i >= 0; i--) { const d = day(Date.now() - i * 86400000); out.days.push({ day: d, joined: joined[d] || 0, left: left[d] || 0 }); }
  // the same number of days just before, as two totals to compare with
  out.before = { joined: 0, left: 0 };
  for (let i = 2 * n - 1; i >= n; i--) { const d = day(Date.now() - i * 86400000); out.before.joined += joined[d] || 0; out.before.left += left[d] || 0; }
  out.topics = ALL_TOPICS.map((id) => ({ id, name: TOPICS[id]?.label || id, people: out.byTopic[id] || 0 }));
  delete out.byTopic;
  return out;
}

// What waits for the owner, as counts. A part that could not be read is null, and the page leaves it out.
async function needs(messages, threads, content) {
  const [cards, campaigns, posts, site] = await Promise.all([projects.checkRows().catch(() => null), soft("campaigns", manage.campaignRows), soft("posts", blog.postRows), soft("site posts", blog.siteRows)]);
  const files = site && new Set(site.filter((p) => p.from === "file").map((p) => p.slug));
  const drafts = soft0(() => JSON.parse(content.drafts || "[]").filter((e) => e.date < day(Date.now())).length);
  return {
    messages: messages ? messages.filter((m) => m.status === "new").length : null,
    support: threads ? threads.filter((t) => t.status === "open").length : null,
    projects: cards ? cards.filter((c) => c.state === "waiting").length : 0,   // 0 too while there is no board
    newsletterDrafts: campaigns ? campaigns.filter((c) => (!c.state || c.state === "draft") && c.archived !== true).length : null,
    stoppedSends: campaigns ? campaigns.filter((c) => c.state === "sending").length : null,
    failedSends: campaigns ? campaigns.filter((c) => c.state === "sent" && (c.failed || 0) > 0 && c.archived !== true && Date.now() - new Date(c.sentAt || 0).getTime() < 30 * 86400000).length : null,
    postDrafts: posts ? posts.filter((p) => p.status === "draft").length : null,
    fileWins: posts && files ? posts.filter((p) => files.has(p.slug)).length : null,
    changelogDrafts: drafts,
  };
}
const soft0 = (fn) => { try { return fn(); } catch { return null; } };
// What happened in the last 24 hours, newest first: what came in, and what was done in the console.
// A line says what kind of thing it was. No name, address or words from anyone.
function feedOf(messages, notes, threads, acts) {
  const edge = new Date(Date.now() - 86400000).toISOString(), recent = (t) => typeof t === "string" && t >= edge;
  return [
    ...(messages || []).filter((m) => recent(m.createdAt)).map((m) => ({ at: m.createdAt, kind: "message", text: "A message came in", section: "messages", id: m.id })),
    ...(notes || []).filter((n) => recent(n.noteAt)).map((n) => ({ at: n.noteAt, kind: "guestbook", text: "A note was written in the guestbook", section: "guestbook" })),
    ...(threads || []).filter((t) => recent(t.lastAt) && t.lastFrom === "person").map((t) => ({ at: t.lastAt, kind: "support", text: "Someone wrote from inside the app", section: "support", id: t.id })),
    ...(acts || []).filter((a) => recent(a.at)).map((a) => ({ at: a.at, kind: a.kind, text: a.action, n: a.n, own: true })),
  ].sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 40);
}

async function overview(q) {
  const n = rangeOf(q);
  const minute = (ms) => `#live#${new Date(ms).toISOString().slice(0, 16)}`;
  const [stats, now, before, votes, list, messages, settings, src, content, threads, wall, acts] = await Promise.all([
    row("#stats"), row(minute(Date.now())), row(minute(Date.now() - 60000)), row("#votes"),
    soft("people", () => people(n)), soft("messages", readMessages), row("#settings"), row(`#src#${day(Date.now()).slice(0, 7)}`), row("#content"), soft("support", support.threadRows),
    soft("wall", wallRows), soft("activity", activity.activityRows),
  ]);
  // visits and sign-ups per day, from the counters the public API keeps: the chosen days, and the same number before them
  const dates = Array.from({ length: 2 * n }, (_, i) => day(Date.now() - (2 * n - 1 - i) * 86400000));
  const counted = (await Promise.all(dates.map((d) => row(`#day#${d}`)))).map((r, i) => ({ day: dates[i], visits: r.visits || 0, signups: r.signups || 0 }));
  const trend = counted.slice(n), sum = (l, k) => l.reduce((a, x) => a + (x[k] || 0), 0);
  const cards = content.board ? JSON.parse(content.board).roadmap.map((c) => c.id) : VOTE_IDS;
  const { email: _key, ...sources } = src;
  return json(200, {
    ok: true, range: n,
    visits: stats.visits || 0, signups: stats.signups || 0, live: Math.max(now.n || 0, before.n || 0),
    list: list && { active: list.active, unsubscribed: list.unsubscribed, days: list.days },
    trend, notes: wall && wall.slice(0, 4).map((x) => ({ message: x.message, createdAt: x.noteAt })), wallCount: list ? list.notes : null,
    // the days before the chosen ones, as totals, so each number can say whether it went up or down
    before: { visits: sum(counted.slice(0, n), "visits"), signups: sum(counted.slice(0, n), "signups"), joined: list ? list.before.joined : null, left: list ? list.before.left : null },
    today: trend[trend.length - 1] || { visits: 0, signups: 0 },
    needs: await needs(messages, threads, content), feed: feedOf(messages, wall, threads, acts),
    latestMessages: messages ? messages.slice(0, 4).map((m) => ({ name: m.name, topic: m.topic, status: m.status, createdAt: m.createdAt, message: String(m.message || "").slice(0, 140) })) : null,
    newMessages: messages ? messages.filter((m) => m.status === "new").length : null,
    // the support inbox as numbers: how many wait to be opened, and how many wait for an answer
    supportUnread: threads ? threads.filter((t) => t.unread).length : null, supportOpen: threads ? threads.filter((t) => t.status === "open").length : null,
    sources: Object.entries(sources).map(([name, visits]) => ({ name, visits })).sort((a, b) => b.visits - a.visits),
    votes: cards.map((id) => ({ id, votes: Math.max(0, votes[id] || 0) })).sort((a, b) => b.votes - a.votes),
    emailStopped: settings.emailsOff === true,
  });
}

// ---- Health: is each function answering, and how fast ----
// Calls, errors, throttles and speed come from the numbers AWS keeps for every function. `state` is ours:
// quiet (no calls), ok (none failed), watch (under one in a hundred failed) or bad. When a function was
// last published is not shown: reading that would also let this function read the other functions' secrets.
let limitKept = 0, limitAt = 0;
/** How many calls AWS lets this account run at one moment. Asked once an hour; the client comes with the runtime. */
async function roomLimit() {
  if (!limitKept || Date.now() - limitAt > 3600000) { const { LambdaClient, GetAccountSettingsCommand } = await import("@aws-sdk/client-lambda"); limitKept = (await new LambdaClient({}).send(new GetAccountSettingsCommand({}))).AccountLimit?.ConcurrentExecutions || 0; limitAt = Date.now(); }
  return limitKept || null;
}
async function health(q) {
  const n = rangeOf(q), end = new Date(Math.ceil(Date.now() / 86400000) * 86400000), start = new Date(end - n * 86400000);
  const m = (id, ns, name, dims, stat) => ({ Id: id, MetricStat: { Metric: { Namespace: ns, MetricName: name, Dimensions: Object.entries(dims).map(([Name, Value]) => ({ Name, Value })) }, Period: 86400, Stat: stat }, ReturnData: true });
  const read = async (client, queries) => {
    const out = await client.send(new GetMetricDataCommand({ StartTime: start, EndTime: end, MetricDataQueries: queries, ScanBy: "TimestampAscending" }));
    return Object.fromEntries((out.MetricDataResults || []).map((r) => [r.Id, (r.Timestamps || []).map((t, i) => ({ day: day(new Date(t).getTime()), n: r.Values[i] }))]));
  };
  const total = (l) => (l || []).reduce((a, p) => a + (p.n || 0), 0);
  const [limit, room, mail, fn, cdn] = await Promise.all([
    soft("health limit", roomLimit),
    // the most calls that ran at one moment, over everything in the account. Past the limit AWS turns people away
    soft("health room", async () => { const r = await read(watch, [m("room", "AWS/Lambda", "ConcurrentExecutions", {}, "Maximum"), m("away", "AWS/Lambda", "Throttles", {}, "Sum")]); return { peak: Math.max(0, ...(r.room || []).map((p) => p.n)), away: total(r.away) }; }),
    soft("health mail", async () => { const r = await read(watch, ["Send", "Bounce", "Complaint"].map((x) => m(x.toLowerCase(), "AWS/SES", x, {}, "Sum"))); return { sent: total(r.send), bounced: total(r.bounce), spam: total(r.complaint) }; }),
    soft("health functions", () => read(watch, HEALTH.flatMap(([f], i) => [m(`c${i}`, "AWS/Lambda", "Invocations", { FunctionName: f }, "Sum"), m(`e${i}`, "AWS/Lambda", "Errors", { FunctionName: f }, "Sum"), m(`t${i}`, "AWS/Lambda", "Throttles", { FunctionName: f }, "Sum"),
      m(`d${i}`, "AWS/Lambda", "Duration", { FunctionName: f }, "Average"), m(`p${i}`, "AWS/Lambda", "Duration", { FunctionName: f }, "p95")]))),
    soft("health site", () => read(watchGlobal, [m("req", "AWS/CloudFront", "Requests", { DistributionId: SITE_DISTRIBUTION, Region: "Global" }, "Sum"), m("s5", "AWS/CloudFront", "5xxErrorRate", { DistributionId: SITE_DISTRIBUTION, Region: "Global" }, "Average"), m("s4", "AWS/CloudFront", "4xxErrorRate", { DistributionId: SITE_DISTRIBUTION, Region: "Global" }, "Average")])),
  ]);
  const functions = fn && HEALTH.map(([name, label], i) => {
    const calls = total(fn[`c${i}`]), errors = total(fn[`e${i}`]), byDay = Object.fromEntries((fn[`c${i}`] || []).map((p) => [p.day, p.n]));
    // the average over the days, each day weighing as much as its calls
    const weight = (fn[`d${i}`] || []).reduce((a, p) => a + (byDay[p.day] || 0), 0);
    const ms = weight ? (fn[`d${i}`] || []).reduce((a, p) => a + p.n * (byDay[p.day] || 0), 0) / weight : null;
    return { name, label, calls, errors, throttles: total(fn[`t${i}`]), ms: ms === null ? null : Math.round(ms), slowMs: (fn[`p${i}`] || []).length ? Math.round(Math.max(...fn[`p${i}`].map((p) => p.n))) : null,
      errorsPerDay: fn[`e${i}`] || [], state: !calls ? "quiet" : !errors ? "ok" : errors / calls < 0.01 ? "watch" : "bad" };
  });
  // a share of requests per day is averaged the same way: by how many requests that day had
  const share = (id) => { const byDay = Object.fromEntries((cdn.req || []).map((p) => [p.day, p.n])), w = (cdn[id] || []).reduce((a, p) => a + (byDay[p.day] || 0), 0); return w ? (cdn[id] || []).reduce((a, p) => a + p.n * (byDay[p.day] || 0), 0) / w : 0; };
  return json(200, { ok: true, days: n, functions, room: room && { ...room, limit }, mail, site: cdn && { requests: total(cdn.req), failed5: share("s5"), failed4: share("s4") }, checkedAt: new Date().toISOString() });
}
/** The email service's own numbers for one whole day: everything we sent that day, not one newsletter. */
async function mailDay(d) {
  const start = new Date(`${d}T00:00:00.000Z`), end = new Date(start.getTime() + 86400000), names = ["Send", "Delivery", "Bounce", "Complaint"];
  const out = await watch.send(new GetMetricDataCommand({ StartTime: start, EndTime: end, MetricDataQueries: names.map((n) => ({ Id: n.toLowerCase(), MetricStat: { Metric: { Namespace: "AWS/SES", MetricName: n }, Period: 86400, Stat: "Sum" }, ReturnData: true })) }));
  const by = Object.fromEntries((out.MetricDataResults || []).map((r) => [r.Id, (r.Values || []).reduce((a, v) => a + v, 0)]));
  return Object.fromEntries(names.map((n) => [n.toLowerCase(), by[n.toLowerCase()] || 0]));
}

// ---- Email: the switches, and what sends what ----
const SWITCHES = ["emails", "welcome", "contactNotice"];
// `stops`: what no longer happens while the switch is off. `last`: when one last went out, and what that time is
// (null where nothing records it). `template`: the email a test can be sent of.
const journeys = (s, last = {}) => [
  { key: "welcome", name: "Welcome email", trigger: "Someone joins the list", to: "The person who joined", stop: true, on: s.welcomeOff !== true, template: "welcome",
    stops: "New people still join the list. They get no welcome email, and none is sent later for the days it was off.", last: last.welcome || null, lastIs: "The last welcome email we sent." },
  { key: "contactNotice", name: "Contact notice", trigger: "Someone sends the contact form or an idea", to: "You", stop: true, on: s.contactNoticeOff !== true,
    stops: "Messages are still kept and show under Messages. You get no email telling you one came in.", last: last.message || null, lastIs: "When the last message came in. The notice itself is not recorded." },
  { key: "newsletter", name: "Newsletter", trigger: "You write it under Newsletter and press Send", to: "Everyone active who chose the topic, narrowed by the labels you pick", stop: false, on: true,
    note: "Stops with the main switch.", last: last.newsletter || null, lastIs: "The last newsletter sent from the console." },
  { key: "reply", name: "Reply to a message", trigger: "You answer a message under Messages", to: "The person who wrote", stop: false, on: true, template: "reply",
    note: "Always on: it only goes out when you press Send.", last: last.reply || null, lastIs: "Your last answer." },
  { key: "update", name: "Product update", trigger: "You send it by hand: node scripts/newsletter.mjs send update --yes", to: "Everyone active who chose that topic", stop: false, on: true, note: "Stops with the main switch.", template: "update",
    last: null, lastIs: "Not recorded: it is sent from a script, not from here." },
  { key: "signinCode", name: "Sign-in code", trigger: "Someone signs in", to: "The person signing in", stop: false, on: true, note: "Sent by the sign-in service. It cannot be stopped here, or nobody could sign in.",
    last: null, lastIs: "Not recorded: the sign-in service does not tell us." },
];
const newest = (list) => list.reduce((a, t) => (typeof t === "string" && t > a ? t : a), "") || null;
async function lastSent() {
  const [list, messages, campaigns] = await Promise.all([soft("people", people), soft("messages", readMessages), soft("campaigns", manage.campaignRows)]);
  return { welcome: list ? list.lastWelcomeAt : null, message: messages ? newest(messages.map((m) => m.createdAt)) : null,
    reply: messages ? newest(messages.flatMap((m) => (m.replies || []).map((r) => r.at))) : null, newsletter: campaigns ? newest(campaigns.filter((c) => c.state === "sent" || c.state === "sending").map((c) => c.sentAt)) : null };
}
async function emailRead(q) {
  const [settings, today, last, account] = await Promise.all([
    row("#settings"), row(`#welcome#${day(Date.now())}`), lastSent(),
    soft("ses", async () => { const a = await ses.send(new GetAccountCommand({})); return { max: a.SendQuota?.Max24HourSend ?? 0, sent: a.SendQuota?.SentLast24Hours ?? 0, perSecond: a.SendQuota?.MaxSendRate ?? 0, sandbox: a.ProductionAccessEnabled === false, enabled: a.SendingEnabled !== false }; }),
  ]);
  const n = rangeOf(q), end = new Date(Math.ceil(Date.now() / 86400000) * 86400000), start = new Date(end - n * 86400000);
  const sending = await soft("ses metrics", async () => {
    const names = ["Send", "Delivery", "Bounce", "Complaint", "Reject"];
    const out = await watch.send(new GetMetricDataCommand({ StartTime: start, EndTime: end, ScanBy: "TimestampAscending",
      MetricDataQueries: names.map((n) => ({ Id: n.toLowerCase(), MetricStat: { Metric: { Namespace: "AWS/SES", MetricName: n }, Period: 86400, Stat: "Sum" }, ReturnData: true })) }));
    const by = Object.fromEntries((out.MetricDataResults || []).map((r) => [r.Id, r]));
    return { ...Object.fromEntries(names.map((n) => [n.toLowerCase(), (by[n.toLowerCase()]?.Values || []).reduce((a, v) => a + v, 0)])), perDay: (by.send?.Timestamps || []).map((t, i) => ({ day: day(new Date(t).getTime()), n: by.send.Values[i] })) };
  });
  return json(200, { ok: true, days: n, sending, on: settings.emailsOff !== true, changedAt: settings.updatedAt || null, journeys: journeys(settings, last), welcomeToday: today.n || 0, account });
}
async function emailWrite(body) {
  if (!SWITCHES.includes(body.key) || typeof body.on !== "boolean") return json(400, { ok: false, error: "Unknown switch." });
  await db.send(new UpdateCommand({
    TableName: TABLE, Key: { email: "#settings" },
    UpdateExpression: "SET #k = :off, updatedAt = :t", ExpressionAttributeNames: { "#k": `${body.key}Off` },
    ExpressionAttributeValues: { ":off": !body.on, ":t": new Date().toISOString() },
  }));
  return emailRead();
}

// ---- Messages from the contact form ----
async function readMessages() {
  const items = await scanAll({ TableName: CONTACT_TABLE, FilterExpression: "attribute_exists(createdAt)" });   // the daily counters have no createdAt
  return items.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 200)
    .map((m) => ({ id: m.id, createdAt: m.createdAt, status: m.status === "closed" ? "done" : m.status || "new", name: m.name, email: m.email, topic: m.topic, message: m.message, source: m.source, replies: m.replies || [] }));   // a closed case is a message that is done
}
async function messageWrite(body) {
  if (typeof body.id !== "string" || body.id.length > 80 || !["new", "answered", "done"].includes(body.status)) return json(400, { ok: false, error: "Unknown message." });
  try {
    await db.send(new UpdateCommand({
      TableName: CONTACT_TABLE, Key: { id: body.id },
      UpdateExpression: `SET #s = :s, updatedAt = :t${body.status === "done" ? ", closedAt = :t" : ""}`, ConditionExpression: "attribute_exists(createdAt)",
      ExpressionAttributeNames: { "#s": "status" }, ExpressionAttributeValues: { ":s": body.status, ":t": new Date().toISOString() },
    }));
  } catch (err) {
    if (err?.name === "ConditionalCheckFailedException") return json(400, { ok: false, error: "Unknown message." });
    throw err;
  }
  return json(200, { ok: true });
}

// ---- The wall ----
// A note is named by a scramble of its writer's address: `wall-remove` takes that name. Who wrote it is shown here,
// to the signed-in owner only. The public GET /wall (services/api) gives no address and no name.
const noteId = (email) => createHash("sha256").update(`note|${email}`).digest("hex").slice(0, 20);
async function wallRows() {
  const out = await db.send(new QueryCommand({
    TableName: TABLE, IndexName: "wall-index", KeyConditionExpression: "wall = :w",
    ExpressionAttributeValues: { ":w": "1" }, ScanIndexForward: false, Limit: 200,
  }));
  return out.Items || [];
}
async function wallRead() {
  const rows = await wallRows(), names = await users.namesOf(rows.map((n) => n.email));
  return json(200, { ok: true, notes: rows.map((n) => ({ id: noteId(n.email), message: n.message, gif: n.gif || undefined, createdAt: n.noteAt, email: n.email, name: names.get(n.email) || "" })) });
}
async function wallRemove(body) {
  const hit = (await wallRows()).find((n) => noteId(n.email) === body.id);
  if (!hit) return json(400, { ok: false, error: "That note is not on the wall." });
  await db.send(new UpdateCommand({ TableName: TABLE, Key: { email: hit.email }, UpdateExpression: "REMOVE wall, message, gif, noteAt" }));
  return json(200, { ok: true });
}

// ---- Search: reads through the same functions as the pages. A note is named by its scramble here too. ----
const search = makeSearch({
  users: manage.peopleRows, accounts: async () => (await accounts.accountRows()).accounts, messages: readMessages,
  notes: async () => (await wallRows()).map((n) => ({ id: noteId(n.email), message: n.message })),
  campaigns: manage.campaignRows, posts: blog.postRows, board: manage.boardRows,
});

const everybody = async () => (await users.everyone()).people;
const addresses = async () => new Set((await users.everyone(null, { withTalk: false })).people.map((p) => p.email));
const find = makeFind({
  users: async () => (await everybody()).map((p) => ({ ...users.shown(p), stageName: users.STAGES[p.stage] })), cases: cases.caseRows, chats: support.threadRows,
  notes: async () => (await wallRows()).map((n) => ({ id: noteId(n.email), message: n.message })), campaigns: manage.campaignRows, posts: blog.postRows,
  templates: templates.templateRows, journeys: flows.journeyRows, roadmap: roadmap.boardRows, media: manage.mediaRows,
  leads: async () => (await leads.leadRows()).map((l) => ({ ...l, stageName: leads.STAGES[l.stage] })),
});

// ---- Usage: the last 30 days, a number per day ----
async function usage(q) {
  const n = rangeOf(q), end = new Date(Math.ceil(Date.now() / 86400000) * 86400000), start = new Date(end - n * 86400000);
  const metric = (id, ns, name, dims) => ({ Id: id, MetricStat: { Metric: { Namespace: ns, MetricName: name, Dimensions: Object.entries(dims).map(([Name, Value]) => ({ Name, Value })) }, Period: 86400, Stat: "Sum" }, ReturnData: true });
  const series = async (client, queries) => {
    const out = await client.send(new GetMetricDataCommand({ StartTime: start, EndTime: end, MetricDataQueries: queries, ScanBy: "TimestampAscending" }));
    return Object.fromEntries((out.MetricDataResults || []).map((r) => [r.Id, (r.Timestamps || []).map((t, i) => ({ day: day(new Date(t).getTime()), n: r.Values[i] }))]));
  };
  const total = (list) => (list || []).reduce((a, p) => a + p.n, 0);
  const [fn, cdn, tables, accountCount, mail] = await Promise.all([
    soft("lambda metrics", () => series(watch, FUNCTIONS.flatMap((f, i) => [metric(`calls${i}`, "AWS/Lambda", "Invocations", { FunctionName: f }), metric(`errors${i}`, "AWS/Lambda", "Errors", { FunctionName: f })]))),
    soft("cdn metrics", () => series(watchGlobal, [metric("requests", "AWS/CloudFront", "Requests", { DistributionId: SITE_DISTRIBUTION, Region: "Global" }), metric("bytes", "AWS/CloudFront", "BytesDownloaded", { DistributionId: SITE_DISTRIBUTION, Region: "Global" })])),
    // a table that is not there yet is left out. The app's own table is not asked about: this role cannot reach it at all.
    Promise.all([TABLE, CONTACT_TABLE, SUPPORT_TABLE, SIGNALS_TABLE].map((t) => soft("table", async () => { const d = (await raw.send(new DescribeTableCommand({ TableName: t }))).Table; return { name: t, rows: d.ItemCount || 0, bytes: d.TableSizeBytes || 0 }; }))).then((l) => (l.some(Boolean) ? l.filter(Boolean) : null)),
    soft("users", async () => (await pool.send(new DescribeUserPoolCommand({ UserPoolId: POOL }))).UserPool?.EstimatedNumberOfUsers ?? 0),
    soft("ses", async () => { const a = await ses.send(new GetAccountCommand({})); return { sent: a.SendQuota?.SentLast24Hours ?? 0, max: a.SendQuota?.Max24HourSend ?? 0 }; }),
  ]);
  const gifs = await soft("gifs", async () => ((await row(`#gifs#${day(Date.now())}`)) || {}).n || 0);
  return json(200, { gifs,
    ok: true, days: n,
    functions: fn && FUNCTIONS.map((name, i) => ({ name, calls: total(fn[`calls${i}`]), errors: total(fn[`errors${i}`]), perDay: fn[`calls${i}`] || [] })),
    site: cdn && { requests: total(cdn.requests), bytes: total(cdn.bytes), perDay: cdn.requests || [] },
    tables, accounts: accountCount, email: mail,
  });
}

// ---- Cost: this month by service, against the budget ----
async function costs() {
  const kept = await row("#admin#costs");
  if (kept.at && Date.now() - new Date(kept.at).getTime() < COST_HOURS * 3600000 && kept.data) return json(200, { ok: true, ...JSON.parse(kept.data), asOf: kept.at });
  const now = new Date(), monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const tomorrow = day(now.getTime() + 86400000), nextMonth = day(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const period = { Start: day(monthStart.getTime()), End: tomorrow };
  const amount = (g) => Number(g?.Metrics?.UnblendedCost?.Amount || 0);
  const notCredits = { Not: { Dimensions: { Key: "RECORD_TYPE", Values: ["Credit", "Refund"] } } };
  const lastStart = day(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)), services = (groups) => (groups || []).map((g) => ({ service: g.Keys[0], cost: amount(g) })).filter((x) => x.cost > 0.00005).sort((a, b) => b.cost - a.cost);
  const [byService, byKind, forecast, budget, lastMonth] = await Promise.all([
    soft("cost by service", async () => ((await bill.send(new GetCostAndUsageCommand({ TimePeriod: period, Granularity: "MONTHLY", Metrics: ["UnblendedCost"], GroupBy: [{ Type: "DIMENSION", Key: "SERVICE" }], Filter: notCredits }))).ResultsByTime?.[0]?.Groups || [])
      .map((g) => ({ service: g.Keys[0], cost: amount(g) })).filter((s) => s.cost > 0.00005).sort((a, b) => b.cost - a.cost)),
    soft("cost by kind", async () => Object.fromEntries(((await bill.send(new GetCostAndUsageCommand({ TimePeriod: period, Granularity: "MONTHLY", Metrics: ["UnblendedCost"], GroupBy: [{ Type: "DIMENSION", Key: "RECORD_TYPE" }] }))).ResultsByTime?.[0]?.Groups || []).map((g) => [g.Keys[0], amount(g)]))),
    // a forecast needs some days of history and some days left in the month; without them there is none
    soft("forecast", async () => tomorrow < nextMonth ? Number((await bill.send(new GetCostForecastCommand({ TimePeriod: { Start: tomorrow, End: nextMonth }, Granularity: "MONTHLY", Metric: "UNBLENDED_COST" }))).Total?.Amount || 0) : 0),
    soft("budget", async () => { const b = (await budgets.send(new DescribeBudgetCommand({ AccountId: ACCOUNT, BudgetName: BUDGET }))).Budget; return { limit: Number(b?.BudgetLimit?.Amount || 0), currency: b?.BudgetLimit?.Unit || "USD" }; }),
    // the whole month before, by service, to set beside this one
    soft("cost last month", async () => services((await bill.send(new GetCostAndUsageCommand({ TimePeriod: { Start: lastStart, End: period.Start }, Granularity: "MONTHLY", Metrics: ["UnblendedCost"], GroupBy: [{ Type: "DIMENSION", Key: "SERVICE" }], Filter: notCredits }))).ResultsByTime?.[0]?.Groups)),
  ]);
  const used = byService ? byService.reduce((a, s) => a + s.cost, 0) : null;
  const credits = byKind ? -((byKind.Credit || 0) + (byKind.Refund || 0)) : null;
  const data = { month: period.Start.slice(0, 7), used, credits, toPay: used === null || credits === null ? null : Math.max(0, used - credits), forecast: forecast === null || used === null ? null : used + forecast, budget, byService,
    last: lastMonth && { month: lastStart.slice(0, 7), used: lastMonth.reduce((a, x) => a + x.cost, 0), byService: lastMonth }, dayOfMonth: now.getUTCDate(), daysInMonth: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate() };
  const at = new Date().toISOString();
  if (byService) await soft("keep costs", () => db.send(new UpdateCommand({ TableName: TABLE, Key: { email: "#admin#costs" }, UpdateExpression: "SET #d = :d, #a = :a", ExpressionAttributeNames: { "#d": "data", "#a": "at" }, ExpressionAttributeValues: { ":d": JSON.stringify(data), ":a": at } })));
  return json(200, { ok: true, ...data, asOf: at });
}

/** `jwks` is passed by tests only. */
export const makeHandler = ({ jwks } = {}) => async (event) => {
  if (flows.isTimer(event)) { await flows.tick(); return { ok: true }; }
  const method = event?.requestContext?.http?.method || "GET";
  const path = (event?.rawPath || "/").replace(/\/+$/, "");
  const route = path.slice(path.lastIndexOf("/") + 1);
  if (method !== "GET" && method !== "POST") return json(405, { ok: false, error: "Method not allowed" });

  const who = await checkToken(event?.headers?.["x-fmw-token"], { clients: [ADMIN_CLIENT], jwks });
  const groups = who?.["cognito:groups"];
  if (!who || !Array.isArray(groups) || !GROUPS.some((g) => groups.includes(g))) return json(401, { ok: false, error: "Sign in again." });

  try {
    if (method === "GET") {
      const q = event?.queryStringParameters || {};
      if (route === "overview") return await overview(q);
      if (route === "health") return await health(q);
      if (route === "activity") return await activity.activityList();
      if (route === "newsletter") return json(200, { ok: true, ...(await people()) });
      if (route === "email") return await emailRead(q);
      if (route === "messages") return json(200, { ok: true, messages: await readMessages() });
      if (route === "wall") return await wallRead();
      if (route === "projects") return await projects.projectsRead({ people: everybody });
      if (route === "usage") return await usage(q);
      if (route === "people") return await users.people(who);
      if (route === "people-stats") return await users.peopleStats(q, who);
      if (route === "cases") return await cases.casesRead(q);
      if (route === "answers") return await cases.answersRead();
      if (route === "signals") return await visits.signals(q);
      if (route === "signals-journeys") return await visits.signalsJourneys(q, await everybody());
      if (route === "signals-funnel") return await visits.signalsFunnel(q, await everybody());
      if (route === "owner") return await ownerRead();
      if (route === "components") return await templates.componentsRead();
      if (route === "journeys") return await flows.journeysRead();
      if (route === "calendar") return await roadmap.calendar(q, { posts: () => soft("posts", blog.postRows), campaigns: () => soft("campaigns", manage.campaignRows) });
      if (route === "leads") return await leads.leadsRead(addresses);
      if (route === "planning") return await planning.planningRead();
      if (route === "campaigns") return await manage.campaignList();
      if (route === "content") return await roadmap.contentRead();
      if (route === "media") return await manage.mediaList();
      if (route === "templates") return await templates.templatesRead();
      if (route === "posts") return await blog.postList({ site: true });
      if (route === "accounts") return await accounts.accountList(who);
      if (route === "support") return await support.supportList(users.namesOf);
      if (route === "signin-email") return await signin.signinRead();
      if (route === "insights") return await insights(q);
      if (route === "app-usage") return await appUsage(q);
      if (route === "costs") return await costs();
      return json(400, { ok: false, error: "Unknown route." });
    }
    let body;
    try {
      const text = event.isBase64Encoded ? Buffer.from(event.body || "", "base64").toString("utf8") : (event.body || "{}");
      if (text.length > (Object.hasOwn(LIMIT, route) ? LIMIT[route] : MAX_BODY)) throw new Error("too large");
      body = JSON.parse(text);
      if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("not an object");
    } catch { return json(400, { ok: false, error: "Invalid request." }); }
    if (route === "search") return await search(body);
    if (route === "find") return await find(body);
    // a look changes nothing: not logged, and the search keeps what it read
    const look = { "message-preview": manage.messagePreview, "template-preview": manage.templatePreview, "post-preview": blog.postPreview, "campaign-preview": manage.campaignPreview,
      "person-read": (b) => users.personRead(b, who, { casesOf: cases.casesOf, runsOf: flows.runsOf }), "person-email-preview": letters.personEmailPreview,
      "case-read": (b) => cases.caseRead(b, who, { person: async (e) => { const p = users.personKey(e) && await users.one(e, who); return p ? users.shown(p) : null; } }), "case-preview": cases.casePreview,
      "template-look": templates.templateLook, "component-look": templates.componentLook, "journey-try": flows.journeyTry, "journey-runs": flows.journeyRuns, "lead-draft": leads.leadDraft,
       "campaign-audience": manage.campaignAudience, "campaign-report": (b) => manage.campaignReport(b, { mailDay }), "post-live": blog.postLive }[route];
    if (look) return await look(body, who);
    console.log("admin change", route);   // what was changed, never by whom or with what
    search.forget(); find.forget();
    const change = { email: emailWrite, message: messageWrite, "wall-remove": wallRemove, "project-decide": projects.projectDecide,
      "people-bulk": users.peopleBulk, "people-export": manage.peopleExport, "people-saved": manage.peopleSaved, "campaign-archive": manage.campaignArchive, "media-alt": manage.mediaAlt, "media-remove": manage.mediaRemove, person: users.personWrite, "person-remove": users.personRemove, "person-email": letters.personEmail,
      campaign: manage.campaignWrite, 
      "campaign-test": manage.campaignTest, "campaign-send": manage.campaignSend, "campaign-remove": manage.campaignRemove,
      "message-reply": manage.messageReply, "signin-email": signin.signinWrite, "signin-email-test": signin.signinTest, content: roadmap.contentWrite, upload: manage.mediaUpload, "media-set": manage.mediaSet, "media-video": manage.mediaVideo, "media-video-remove": manage.mediaVideoRemove,
      template: manage.templateWrite, "template-test": manage.templateTest,
      "case-reply": cases.caseReply, "case-close": cases.caseClose, "case-reopen": cases.caseReopen, "case-set": cases.caseSet, answers: cases.answersWrite,
      "template-save": templates.templateSave, "template-copy": templates.templateCopy, "template-archive": templates.templateArchive, "template-remove": (b) => templates.templateRemove(b, who, { usedIn: flows.sending }), "template-try": templates.templateTry,
      "component-save": templates.componentSave, "component-remove": templates.componentRemove,
      "journey-save": flows.journeySave, "journey-switch": flows.journeySwitch, "journey-copy": flows.journeyCopy, "journey-remove": flows.journeyRemove,
      owner: ownerWrite, card: roadmap.cardWrite, "card-remove": roadmap.cardRemove, "card-done": roadmap.cardDone, "card-undo": roadmap.cardUndo, "cards-place": roadmap.cardsPlace,
      lead: (b) => leads.leadWrite(b, who, { users: addresses }), "lead-mark": leads.leadMark, "lead-note": leads.leadNote, "lead-remove": leads.leadRemove,
      issue: planning.issueWrite, "issues-add": planning.issuesAdd, "issue-move": planning.issueMove, "issue-note": planning.issueNote, "issue-remove": planning.issueRemove,
      "post-import": blog.postImport, "support-thread": support.supportThread, "support-reply": support.supportReply, "support-close": support.supportClose,
      "post-read": blog.postRead, post: blog.postWrite, "post-remove": blog.postRemove, "site-rebuild": blog.siteRebuild,
      "account-invite": accounts.accountInvite, "account-disable": accounts.accountDisable, "account-enable": accounts.accountEnable, "account-remove": accounts.accountRemove }[route];
    if (!change) return json(400, { ok: false, error: "Unknown route." });
    const out = await change(body, who);
    // a change that worked gets one line in the activity log: what kind of thing, and when
    if (out?.statusCode === 200 && route !== "post-read" && route !== "support-thread") { let result = {}; try { result = JSON.parse(out.body); } catch { /* no line needs it */ } await activity.record(route, body, result); }
    return out;
  } catch (err) {
    console.error("admin error", route, err?.name || "error");
    return json(500, { ok: false, error: "That did not work. Try again." });
  }
};
export const handler = makeHandler();
