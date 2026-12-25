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
//   GET  /costs         this month's bill by service, against the budget (kept for 12 hours)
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
import { makeSearch } from "./search.mjs";
import * as support from "./support.mjs";
import * as signin from "./signin.mjs";

const TABLE = process.env.TABLE_NAME || "flexmywork-newsletter";
const CONTACT_TABLE = process.env.CONTACT_TABLE || "flexmywork-contact";
const ACCOUNT = process.env.ACCOUNT_ID || "424052746059";
const BUDGET = process.env.BUDGET_NAME || "flexmywork-monthly";
const POOL = process.env.POOL_ID || "ap-south-1_UdlcFcDxy";
const SITE_DISTRIBUTION = process.env.SITE_DISTRIBUTION || "E3NYV6QR2SS78M";
const FUNCTIONS = ["flexmywork-subscribe", "flexmywork-admin-api"];
const GROUPS = ["owner", "admin"];
const COST_HOURS = 12;   // each look at the bill costs a cent, so it is kept
const MAX_BODY = 32 * 1024, MAX_POST = 96 * 1024, MAX_UPLOAD = 4.5 * 1024 * 1024;   // a picture travels as text, a third larger than the file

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
async function people() {
  const items = await scanAll({
    TableName: TABLE,
    ProjectionExpression: "#s, topics, #g, createdAt, #src, wall, welcomeSentAt, unsubscribedAt",
    FilterExpression: "attribute_exists(#s)",   // rows without a status are counters, not people
    ExpressionAttributeNames: { "#s": "status", "#g": "segments", "#src": "source" },
  });
  const out = { active: 0, unsubscribed: 0, welcomed: 0, notes: 0, byTopic: {}, bySegment: {}, bySource: {}, days: [] };
  const joined = {}, left = {};
  for (const p of items) {
    if (p.status === "active") {
      out.active += 1;
      for (const t of p.topics || ALL_TOPICS) tally(out.byTopic, t);
      for (const g of p.segments || []) tally(out.bySegment, g);
    } else out.unsubscribed += 1;
    if (p.welcomeSentAt) out.welcomed += 1;
    if (p.wall) out.notes += 1;
    tally(out.bySource, p.source || "landing");
    tally(joined, String(p.createdAt || "").slice(0, 10));
    tally(left, String(p.unsubscribedAt || "").slice(0, 10));
  }
  for (let i = 29; i >= 0; i--) { const d = day(Date.now() - i * 86400000); out.days.push({ day: d, joined: joined[d] || 0, left: left[d] || 0 }); }
  out.topics = ALL_TOPICS.map((id) => ({ id, name: TOPICS[id]?.label || id, people: out.byTopic[id] || 0 }));
  delete out.byTopic;
  return out;
}

async function overview() {
  const minute = (ms) => `#live#${new Date(ms).toISOString().slice(0, 16)}`;
  const [stats, now, before, votes, list, messages, settings, src, content, threads] = await Promise.all([
    row("#stats"), row(minute(Date.now())), row(minute(Date.now() - 60000)), row("#votes"),
    soft("people", people), soft("messages", readMessages), row("#settings"), row(`#src#${day(Date.now()).slice(0, 7)}`), row("#content"), soft("support", support.threadRows),
  ]);
  // visits and sign-ups per day, from the counters the public API keeps
  const dates = Array.from({ length: 30 }, (_, i) => day(Date.now() - (29 - i) * 86400000));
  const trend = (await Promise.all(dates.map((d) => row(`#day#${d}`)))).map((r, i) => ({ day: dates[i], visits: r.visits || 0, signups: r.signups || 0 }));
  const notes = await soft("wall", async () => (await wallRows()).slice(0, 4).map((n) => ({ message: n.message, createdAt: n.noteAt })));
  const cards = content.board ? JSON.parse(content.board).roadmap.map((c) => c.id) : VOTE_IDS;
  const { email: _key, ...sources } = src;
  return json(200, {
    ok: true,
    visits: stats.visits || 0, signups: stats.signups || 0, live: Math.max(now.n || 0, before.n || 0),
    list: list && { active: list.active, unsubscribed: list.unsubscribed, days: list.days },
    trend, notes, wallCount: list ? list.notes : null,
    latestMessages: messages ? messages.slice(0, 4).map((m) => ({ name: m.name, topic: m.topic, status: m.status, createdAt: m.createdAt, message: String(m.message || "").slice(0, 140) })) : null,
    newMessages: messages ? messages.filter((m) => m.status === "new").length : null,
    // the support inbox as numbers: how many wait to be opened, and how many wait for an answer
    supportUnread: threads ? threads.filter((t) => t.unread).length : null, supportOpen: threads ? threads.filter((t) => t.status === "open").length : null,
    sources: Object.entries(sources).map(([name, visits]) => ({ name, visits })).sort((a, b) => b.visits - a.visits),
    votes: cards.map((id) => ({ id, votes: Math.max(0, votes[id] || 0) })).sort((a, b) => b.votes - a.votes),
    emailStopped: settings.emailsOff === true,
  });
}

// ---- Email: the switches, and what sends what ----
const SWITCHES = ["emails", "welcome", "contactNotice"];
const journeys = (s) => [
  { key: "welcome", name: "Welcome email", trigger: "Someone joins the list", to: "The person who joined", stop: true, on: s.welcomeOff !== true },
  { key: "contactNotice", name: "Contact notice", trigger: "Someone sends the contact form or an idea", to: "You", stop: true, on: s.contactNoticeOff !== true },
  { key: "update", name: "Product update", trigger: "You send it by hand: node scripts/newsletter.mjs send update --yes", to: "Everyone active who chose that topic", stop: false, on: true, note: "Stops with the main switch." },
  { key: "signinCode", name: "Sign-in code", trigger: "Someone signs in", to: "The person signing in", stop: false, on: true, note: "Sent by the sign-in service. It cannot be stopped here, or nobody could sign in." },
];
async function emailRead() {
  const [settings, today, account] = await Promise.all([
    row("#settings"), row(`#welcome#${day(Date.now())}`),
    soft("ses", async () => { const a = await ses.send(new GetAccountCommand({})); return { max: a.SendQuota?.Max24HourSend ?? 0, sent: a.SendQuota?.SentLast24Hours ?? 0, perSecond: a.SendQuota?.MaxSendRate ?? 0, sandbox: a.ProductionAccessEnabled === false, enabled: a.SendingEnabled !== false }; }),
  ]);
  const end = new Date(Math.ceil(Date.now() / 86400000) * 86400000), start = new Date(end - 30 * 86400000);
  const sending = await soft("ses metrics", async () => {
    const names = ["Send", "Delivery", "Bounce", "Complaint", "Reject"];
    const out = await watch.send(new GetMetricDataCommand({ StartTime: start, EndTime: end, ScanBy: "TimestampAscending",
      MetricDataQueries: names.map((n) => ({ Id: n.toLowerCase(), MetricStat: { Metric: { Namespace: "AWS/SES", MetricName: n }, Period: 86400, Stat: "Sum" }, ReturnData: true })) }));
    const by = Object.fromEntries((out.MetricDataResults || []).map((r) => [r.Id, r]));
    return { ...Object.fromEntries(names.map((n) => [n.toLowerCase(), (by[n.toLowerCase()]?.Values || []).reduce((a, v) => a + v, 0)])), perDay: (by.send?.Timestamps || []).map((t, i) => ({ day: day(new Date(t).getTime()), n: by.send.Values[i] })) };
  });
  return json(200, { ok: true, sending, on: settings.emailsOff !== true, changedAt: settings.updatedAt || null, journeys: journeys(settings), welcomeToday: today.n || 0, account });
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
    .map((m) => ({ id: m.id, createdAt: m.createdAt, status: m.status || "new", name: m.name, email: m.email, topic: m.topic, message: m.message, source: m.source, replies: m.replies || [] }));
}
async function messageWrite(body) {
  if (typeof body.id !== "string" || body.id.length > 80 || !["new", "answered", "done"].includes(body.status)) return json(400, { ok: false, error: "Unknown message." });
  try {
    await db.send(new UpdateCommand({
      TableName: CONTACT_TABLE, Key: { id: body.id },
      UpdateExpression: "SET #s = :s, updatedAt = :t", ConditionExpression: "attribute_exists(createdAt)",
      ExpressionAttributeNames: { "#s": "status" }, ExpressionAttributeValues: { ":s": body.status, ":t": new Date().toISOString() },
    }));
  } catch (err) {
    if (err?.name === "ConditionalCheckFailedException") return json(400, { ok: false, error: "Unknown message." });
    throw err;
  }
  return json(200, { ok: true });
}

// ---- The wall ----
// A note is named by a scramble of its writer's address, so the address never reaches the page.
const noteId = (email) => createHash("sha256").update(`note|${email}`).digest("hex").slice(0, 20);
async function wallRows() {
  const out = await db.send(new QueryCommand({
    TableName: TABLE, IndexName: "wall-index", KeyConditionExpression: "wall = :w",
    ExpressionAttributeValues: { ":w": "1" }, ScanIndexForward: false, Limit: 200,
  }));
  return out.Items || [];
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

// ---- Usage: the last 30 days, a number per day ----
async function usage() {
  const end = new Date(Math.ceil(Date.now() / 86400000) * 86400000), start = new Date(end - 30 * 86400000);
  const metric = (id, ns, name, dims) => ({ Id: id, MetricStat: { Metric: { Namespace: ns, MetricName: name, Dimensions: Object.entries(dims).map(([Name, Value]) => ({ Name, Value })) }, Period: 86400, Stat: "Sum" }, ReturnData: true });
  const series = async (client, queries) => {
    const out = await client.send(new GetMetricDataCommand({ StartTime: start, EndTime: end, MetricDataQueries: queries, ScanBy: "TimestampAscending" }));
    return Object.fromEntries((out.MetricDataResults || []).map((r) => [r.Id, (r.Timestamps || []).map((t, i) => ({ day: day(new Date(t).getTime()), n: r.Values[i] }))]));
  };
  const total = (list) => (list || []).reduce((a, p) => a + p.n, 0);
  const [fn, cdn, tables, users, mail] = await Promise.all([
    soft("lambda metrics", () => series(watch, FUNCTIONS.flatMap((f, i) => [metric(`calls${i}`, "AWS/Lambda", "Invocations", { FunctionName: f }), metric(`errors${i}`, "AWS/Lambda", "Errors", { FunctionName: f })]))),
    soft("cdn metrics", () => series(watchGlobal, [metric("requests", "AWS/CloudFront", "Requests", { DistributionId: SITE_DISTRIBUTION, Region: "Global" }), metric("bytes", "AWS/CloudFront", "BytesDownloaded", { DistributionId: SITE_DISTRIBUTION, Region: "Global" })])),
    soft("tables", () => Promise.all([TABLE, CONTACT_TABLE].map(async (t) => { const d = (await raw.send(new DescribeTableCommand({ TableName: t }))).Table; return { name: t, rows: d.ItemCount || 0, bytes: d.TableSizeBytes || 0 }; }))),
    soft("users", async () => (await pool.send(new DescribeUserPoolCommand({ UserPoolId: POOL }))).UserPool?.EstimatedNumberOfUsers ?? 0),
    soft("ses", async () => { const a = await ses.send(new GetAccountCommand({})); return { sent: a.SendQuota?.SentLast24Hours ?? 0, max: a.SendQuota?.Max24HourSend ?? 0 }; }),
  ]);
  const gifs = await soft("gifs", async () => ((await row(`#gifs#${day(Date.now())}`)) || {}).n || 0);
  return json(200, { gifs,
    ok: true, days: 30,
    functions: fn && FUNCTIONS.map((name, i) => ({ name, calls: total(fn[`calls${i}`]), errors: total(fn[`errors${i}`]), perDay: fn[`calls${i}`] || [] })),
    site: cdn && { requests: total(cdn.requests), bytes: total(cdn.bytes), perDay: cdn.requests || [] },
    tables, accounts: users, email: mail,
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
  const [byService, byKind, forecast, budget] = await Promise.all([
    soft("cost by service", async () => ((await bill.send(new GetCostAndUsageCommand({ TimePeriod: period, Granularity: "MONTHLY", Metrics: ["UnblendedCost"], GroupBy: [{ Type: "DIMENSION", Key: "SERVICE" }], Filter: notCredits }))).ResultsByTime?.[0]?.Groups || [])
      .map((g) => ({ service: g.Keys[0], cost: amount(g) })).filter((s) => s.cost > 0.00005).sort((a, b) => b.cost - a.cost)),
    soft("cost by kind", async () => Object.fromEntries(((await bill.send(new GetCostAndUsageCommand({ TimePeriod: period, Granularity: "MONTHLY", Metrics: ["UnblendedCost"], GroupBy: [{ Type: "DIMENSION", Key: "RECORD_TYPE" }] }))).ResultsByTime?.[0]?.Groups || []).map((g) => [g.Keys[0], amount(g)]))),
    // a forecast needs some days of history and some days left in the month; without them there is none
    soft("forecast", async () => tomorrow < nextMonth ? Number((await bill.send(new GetCostForecastCommand({ TimePeriod: { Start: tomorrow, End: nextMonth }, Granularity: "MONTHLY", Metric: "UNBLENDED_COST" }))).Total?.Amount || 0) : 0),
    soft("budget", async () => { const b = (await budgets.send(new DescribeBudgetCommand({ AccountId: ACCOUNT, BudgetName: BUDGET }))).Budget; return { limit: Number(b?.BudgetLimit?.Amount || 0), currency: b?.BudgetLimit?.Unit || "USD" }; }),
  ]);
  const used = byService ? byService.reduce((a, s) => a + s.cost, 0) : null;
  const credits = byKind ? -((byKind.Credit || 0) + (byKind.Refund || 0)) : null;
  const data = { month: period.Start.slice(0, 7), used, credits, toPay: used === null || credits === null ? null : Math.max(0, used - credits), forecast: forecast === null || used === null ? null : used + forecast, budget, byService };
  const at = new Date().toISOString();
  if (byService) await soft("keep costs", () => db.send(new UpdateCommand({ TableName: TABLE, Key: { email: "#admin#costs" }, UpdateExpression: "SET #d = :d, #a = :a", ExpressionAttributeNames: { "#d": "data", "#a": "at" }, ExpressionAttributeValues: { ":d": JSON.stringify(data), ":a": at } })));
  return json(200, { ok: true, ...data, asOf: at });
}

/** `jwks` is passed by tests only. */
export const makeHandler = ({ jwks } = {}) => async (event) => {
  const method = event?.requestContext?.http?.method || "GET";
  const path = (event?.rawPath || "/").replace(/\/+$/, "");
  const route = path.slice(path.lastIndexOf("/") + 1);
  if (method !== "GET" && method !== "POST") return json(405, { ok: false, error: "Method not allowed" });

  const who = await checkToken(event?.headers?.["x-fmw-token"], { clients: [ADMIN_CLIENT], jwks });
  const groups = who?.["cognito:groups"];
  if (!who || !Array.isArray(groups) || !GROUPS.some((g) => groups.includes(g))) return json(401, { ok: false, error: "Sign in again." });

  try {
    if (method === "GET") {
      if (route === "overview") return await overview();
      if (route === "newsletter") return json(200, { ok: true, ...(await people()) });
      if (route === "email") return await emailRead();
      if (route === "messages") return json(200, { ok: true, messages: await readMessages() });
      if (route === "wall") return json(200, { ok: true, notes: (await wallRows()).map((n) => ({ id: noteId(n.email), message: n.message, gif: n.gif || undefined, createdAt: n.noteAt })) });
      if (route === "usage") return await usage();
      if (route === "people") return await manage.peopleList();
      if (route === "campaigns") return await manage.campaignList();
      if (route === "content") return await manage.contentRead();
      if (route === "media") return await manage.mediaList();
      if (route === "templates") return await manage.templateRead();
      if (route === "posts") return await blog.postList({ site: true });
      if (route === "accounts") return await accounts.accountList(who);
      if (route === "support") return await support.supportList();
      if (route === "signin-email") return await signin.signinRead();
      if (route === "app-usage") return await appUsage();
      if (route === "costs") return await costs();
      return json(400, { ok: false, error: "Unknown route." });
    }
    let body;
    try {
      const text = event.isBase64Encoded ? Buffer.from(event.body || "", "base64").toString("utf8") : (event.body || "{}");
      if (text.length > (route === "upload" ? MAX_UPLOAD : route === "post" || route === "post-preview" || route === "content" || route === "signin-email" || route === "signin-email-test" ? MAX_POST : MAX_BODY)) throw new Error("too large");
      body = JSON.parse(text);
      if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("not an object");
    } catch { return json(400, { ok: false, error: "Invalid request." }); }
    if (route === "search") return await search(body);
    if (route === "message-preview" || route === "template-preview" || route === "post-preview" || route === "campaign-preview") return await { "message-preview": manage.messagePreview, "template-preview": manage.templatePreview, "post-preview": blog.postPreview, "campaign-preview": manage.campaignPreview }[route](body);   // a look changes nothing: not logged, and the search keeps what it read
    console.log("admin change", route);   // what was changed, never by whom or with what
    search.forget();
    if (route === "email") return await emailWrite(body);
    if (route === "message") return await messageWrite(body);
    if (route === "wall-remove") return await wallRemove(body);
    const change = { person: manage.personWrite, "person-remove": manage.personRemove, campaign: manage.campaignWrite, "campaign-preview": manage.campaignPreview,
      "campaign-test": manage.campaignTest, "campaign-send": manage.campaignSend, "campaign-remove": manage.campaignRemove,
      "message-reply": manage.messageReply, "message-preview": manage.messagePreview, "signin-email": signin.signinWrite, "signin-email-test": signin.signinTest, content: manage.contentWrite, upload: manage.mediaUpload,
      template: manage.templateWrite, "template-preview": manage.templatePreview, "template-test": manage.templateTest,
      "post-import": blog.postImport, "support-thread": support.supportThread, "support-reply": support.supportReply, "support-close": support.supportClose,
      "post-read": blog.postRead, post: blog.postWrite, "post-preview": blog.postPreview, "post-remove": blog.postRemove, "site-rebuild": blog.siteRebuild,
      "account-invite": accounts.accountInvite, "account-disable": accounts.accountDisable, "account-enable": accounts.accountEnable, "account-remove": accounts.accountRemove }[route];
    if (change) return await change(body, who);
    return json(400, { ok: false, error: "Unknown route." });
  } catch (err) {
    console.error("admin error", route, err?.name || "error");
    return json(500, { ok: false, error: "That did not work. Try again." });
  }
};
export const handler = makeHandler();
