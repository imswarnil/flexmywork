// The parts of the admin API that change things: people on the list, newsletters, replies to messages,
// the roadmap and changelog, and pictures. The token and group are checked in handler.mjs before any of
// these run. Email addresses are returned here, to the owner only, because managing a list needs them;
// they are never written to the log.
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, DeleteCommand, GetCommand, ScanCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { SESv2Client, GetAccountCommand, SendEmailCommand } from "@aws-sdk/client-sesv2";
import { S3Client, DeleteObjectCommand, ListObjectsV2Command, PutObjectCommand } from "@aws-sdk/client-s3";
import { randomUUID } from "node:crypto";
import { cleanTheme, renderEmail } from "../../api/src/emails/layout.mjs";
import { mdBody, youtube } from "../../api/src/emails/md.mjs";
import { renderWelcomeEmail, welcomeParts } from "../../api/src/emails/welcome.mjs";
import { renderUpdateEmail, updateParts } from "../../api/src/emails/update.mjs";
import { ALL_TOPICS, ALL_SEGMENTS, cleanTopics } from "../../api/src/topics.mjs";

const TABLE = process.env.TABLE_NAME || "flexmywork-newsletter";
const CONTACT_TABLE = process.env.CONTACT_TABLE || "flexmywork-contact";
const SITE = process.env.SITE_URL || "https://flexmywork.com";
const FROM = process.env.FROM_EMAIL || "Flexmywork <admin@flexmywork.com>";
const REPLY_TO = "admin@flexmywork.com";
const MEDIA_BUCKET = process.env.MEDIA_BUCKET || "flexmywork-web-424052746059";
const SEND_SECONDS = 14;   // one call sends for this long, then the page asks again
const SEND_GAP_MS = 110;   // about nine a second, under the email service's limit

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });
const ses = new SESv2Client({});
const s3 = new S3Client({});
const json = (statusCode, obj) => ({ statusCode, headers: { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" }, body: JSON.stringify(obj) });
const bad = (error) => json(400, { ok: false, error });
const clean = (v, max) => String(v ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim().slice(0, max);
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const row = async (key) => (await db.send(new GetCommand({ TableName: TABLE, Key: { email: key } }))).Item;
async function scanAll(input) {
  const items = [];
  let start;
  do { const page = await db.send(new ScanCommand({ ...input, ExclusiveStartKey: start })); items.push(...(page.Items || [])); start = page.LastEvaluatedKey; } while (start);
  return items;
}

// ---- People on the list ----
export async function peopleRows() {
  const items = await scanAll({
    // a person is a row with a status whose key is an address: a blog post has a status too, and its key starts with #
    TableName: TABLE, FilterExpression: "attribute_exists(#s) AND NOT begins_with(email, :h)", ExpressionAttributeNames: { "#s": "status", "#g": "segments", "#src": "source" }, ExpressionAttributeValues: { ":h": "#" },
    ProjectionExpression: "email, #s, topics, #g, createdAt, #src, wall, sentCount, lastSentAt, lastEmail, unsubscribedAt",
  });
  return items.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 5000).map((p) => ({
    email: p.email, status: p.status, topics: [...(p.topics || [])], segments: [...(p.segments || [])], joined: p.createdAt, source: p.source || "landing",
    note: !!p.wall, sent: p.sentCount || 0, lastSentAt: p.lastSentAt || null, lastEmail: p.lastEmail || null, leftAt: p.unsubscribedAt || null,
  }));
}
export const peopleList = async () => json(200, { ok: true, people: await peopleRows(), topics: ALL_TOPICS, segments: ALL_SEGMENTS, saved: savedOf(await row("#admin#saved")) });
const personKey = (body) => { const e = String(body.email || "").trim().toLowerCase(); return EMAIL_RE.test(e) && !e.startsWith("#") ? e : null; };
export async function personWrite(body) {
  const email = personKey(body);
  if (!email) return bad("Unknown person.");
  const set = ["updatedAt = :t"], remove = [], names = {}, values = { ":t": new Date().toISOString() };
  if (body.status === "active" || body.status === "unsubscribed") {
    set.push("#s = :s"); names["#s"] = "status"; values[":s"] = body.status;
    if (body.status === "unsubscribed") { set.push("unsubscribedAt = :t"); remove.push("wall", "game"); } else remove.push("unsubscribedAt");
  }
  const sets = (list, all) => [...new Set((Array.isArray(list) ? list : []).filter((x) => all.includes(x)))];
  for (const [field, name, all] of [["topics", "topics", ALL_TOPICS], ["segments", "#g", ALL_SEGMENTS]]) {
    if (body[field] === undefined) continue;
    const list = field === "topics" ? cleanTopics(body.topics) : sets(body.segments, all);
    if (name === "#g") names["#g"] = "segments";
    if (list.length) { set.push(`${name} = :${field}`); values[`:${field}`] = new Set(list); } else remove.push(name);
  }
  try {
    await db.send(new UpdateCommand({
      TableName: TABLE, Key: { email }, ConditionExpression: "attribute_exists(email)",
      UpdateExpression: `SET ${set.join(", ")}${remove.length ? ` REMOVE ${remove.join(", ")}` : ""}`,
      ...(Object.keys(names).length ? { ExpressionAttributeNames: names } : {}), ExpressionAttributeValues: values,
    }));
  } catch (err) { if (err?.name === "ConditionalCheckFailedException") return bad("Unknown person."); throw err; }
  return json(200, { ok: true });
}
// Deleting is final: the row, with the person's note and score, is gone.
export async function personRemove(body) {
  const email = personKey(body);
  if (!email) return bad("Unknown person.");
  await db.send(new DeleteCommand({ TableName: TABLE, Key: { email } }));
  return json(200, { ok: true });
}


// One person, with what the list knows of them: when they joined, what was sent, their note and score.
// Roadmap votes are counted without knowing who voted, so there are none to show. The secret in their
// email links is never returned.
export async function personRead(body) {
  const email = personKey(body), p = email && await row(email);
  if (!p?.status) return bad("Unknown person.");
  return json(200, { ok: true, person: {
    email, status: p.status, topics: [...(p.topics || [])], segments: [...(p.segments || [])], joined: p.createdAt || null, source: p.source || "landing", agreedAt: p.consentAt || null, leftAt: p.unsubscribedAt || null,
    welcomeAt: p.welcomeSentAt || null, sent: p.sentCount || 0, lastSentAt: p.lastSentAt || null, lastEmail: p.lastEmail || null,
    note: p.wall ? { message: String(p.message || ""), gif: !!p.gif, at: p.noteAt || null } : null,
    score: typeof p.score === "number" ? { score: p.score, wpm: p.wpm ?? null, at: p.scoreAt || null, onBoard: !!p.game } : null,
  } });
}

// Many people at once: put a label on, take one off, unsubscribe, or delete. Deleting needs the words
// "delete <how many>" typed again, so one wrong press cannot do it. A row that is not a person is skipped.
const MAX_BULK = 500, BULK = ["add-segment", "remove-segment", "unsubscribe", "delete"];
export async function peopleBulk(body) {
  if (!BULK.includes(body.action)) return bad("Unknown action.");
  if (!Array.isArray(body.emails) || !body.emails.length || body.emails.length > MAX_BULK) return bad(`Choose 1 to ${MAX_BULK} users.`);
  const emails = [...new Set(body.emails.map((e) => personKey({ email: e })).filter(Boolean))];
  if (emails.length !== body.emails.length) return bad("One of these is not a user.");
  const label = body.action.endsWith("segment");
  if (label && !ALL_SEGMENTS.includes(body.segment)) return bad("Unknown label.");
  if (body.action === "delete" && String(body.confirm || "").trim().toLowerCase() !== `delete ${emails.length}`) return bad(`Type "delete ${emails.length}" to delete them.`);
  const now = new Date().toISOString();
  let done = 0, skipped = 0;
  for (const email of emails) {
    try {
      if (body.action === "delete") await db.send(new DeleteCommand({ TableName: TABLE, Key: { email }, ConditionExpression: "attribute_exists(#s)", ExpressionAttributeNames: { "#s": "status" } }));
      else if (body.action === "unsubscribe") await db.send(new UpdateCommand({ TableName: TABLE, Key: { email }, ConditionExpression: "#s = :a", UpdateExpression: "SET #s = :u, updatedAt = :t, unsubscribedAt = :t REMOVE wall, game",
        ExpressionAttributeNames: { "#s": "status" }, ExpressionAttributeValues: { ":a": "active", ":u": "unsubscribed", ":t": now } }));
      else await db.send(new UpdateCommand({ TableName: TABLE, Key: { email }, ConditionExpression: "attribute_exists(#s)", UpdateExpression: `SET updatedAt = :t ${body.action === "add-segment" ? "ADD" : "DELETE"} #g :g`,
        ExpressionAttributeNames: { "#s": "status", "#g": "segments" }, ExpressionAttributeValues: { ":t": now, ":g": new Set([body.segment]) } }));
      done++;
    } catch (err) { if (err?.name !== "ConditionalCheckFailedException") throw err; skipped++; }   // gone, or already in that state
  }
  return json(200, { ok: true, done, skipped });
}

// The list as a file, for the owner alone: an admin can work with the list here but not take it away.
// A cell that a spreadsheet would run as a formula gets a quote in front of it.
const cell = (v) => { const s = String(v ?? ""), safe = /^[=+\-@\t\r]/.test(s) ? "'" + s : s; return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };
export async function peopleExport(body, who) {
  if (!(who?.["cognito:groups"] || []).includes("owner")) return bad("Only the owner can export the list.");
  const only = Array.isArray(body.emails) ? new Set(body.emails.slice(0, 5000).map((e) => String(e).toLowerCase())) : null;
  const rows = (await peopleRows()).filter((p) => !only || only.has(p.email));
  const lines = [["email", "status", "gets", "labels", "joined", "source", "emails_sent", "last_email", "left"], ...rows.map((p) => [p.email, p.status, p.topics.join(" "), p.segments.join(" "), p.joined || "", p.source, p.sent, p.lastEmail || "", p.leftAt || ""])];
  return json(200, { ok: true, rows: rows.length, csv: lines.map((l) => l.map(cell).join(",")).join("\n") + "\n" });
}

// Saved segments: a few filters over the list, kept by name in one row, `#admin#saved`. A filter holds
// choices from fixed lists only. What is typed in the search box is not kept: it could be an address.
const MAX_SAVED = 12;
const savedOne = (v) => ({ id: /^[a-z0-9]{4,12}$/.test(v?.id || "") ? v.id : randomUUID().slice(0, 8), name: clean(v?.name, 40),
  status: ["active", "unsubscribed", "none"].includes(v?.status) ? v.status : "", topic: ALL_TOPICS.includes(v?.topic) ? v.topic : "", segment: ALL_SEGMENTS.includes(v?.segment) ? v.segment : "",
  source: /^[a-z0-9-]{1,30}$/.test(v?.source || "") ? v.source : "", note: ["yes", "no"].includes(v?.note) ? v.note : "", ...savedMore(v) });
// what the one list of users can be narrowed by besides; only what was chosen is kept
const STAGE_IDS = ["newsletter", "invited", "never", "active", "quiet", "away", "left", "known"];
function savedMore(v) {
  const stage = (Array.isArray(v?.stage) ? v.stage : [v?.stage]).filter((x) => STAGE_IDS.includes(x)), tag = clean(v?.tag, 24), region = clean(v?.region, 60);
  return { ...(stage.length ? { stage: Array.isArray(v.stage) ? stage : stage[0] } : {}), ...(["free", "plus", "premium", "paid"].includes(v?.plan) ? { plan: v.plan } : {}), ...(["any", "none", "invited", "confirmed", "disabled"].includes(v?.account) ? { account: v.account } : {}),
    ...(/^[A-Z]{2}$/.test(v?.country || "") ? { country: v.country } : {}), ...(region && !region.includes("@") ? { region } : {}), ...(["phone", "tablet", "computer"].includes(v?.device) ? { device: v.device } : {}), ...(tag && !tag.includes("@") ? { tag } : {}), ...(v?.power === true ? { power: true } : {}) };
}
export const savedOf = (r) => { try { return (JSON.parse(r?.people || "[]") || []).map(savedOne).filter((v) => v.name).slice(0, MAX_SAVED); } catch { return []; } };
export async function peopleSaved(body) {
  if (!Array.isArray(body.saved) || body.saved.length > MAX_SAVED) return bad(`Keep ${MAX_SAVED} segments at most.`);
  const saved = body.saved.map(savedOne);
  if (saved.some((v) => v.name.length < 2)) return bad("Give the segment a name.");
  await db.send(new UpdateCommand({ TableName: TABLE, Key: { email: "#admin#saved" }, UpdateExpression: "SET people = :p, updatedAt = :t", ExpressionAttributeValues: { ":p": JSON.stringify(saved), ":t": new Date().toISOString() } }));
  return json(200, { ok: true, saved });
}

// ---- Newsletters written in the console ----
// One row each, key `#campaign#<time>#<id>`. A person's row remembers the last campaign sent to them
// (`lastCampaign`), so a send can stop and go on later without anyone getting it twice.
const campaignKey = (id) => (typeof id === "string" && /^[0-9TZ:.\-]{20,30}#[a-f0-9]{8}$/.test(id) ? `#campaign#${id}` : null);
const fields = (body) => ({
  subject: clean(body.subject, 150), preheader: clean(body.preheader, 200), heading: clean(body.heading, 120),
  body: String(body.body ?? "").slice(0, 20000), buttonLabel: clean(body.buttonLabel, 40), buttonUrl: /^https:\/\//.test(body.buttonUrl || "") ? clean(body.buttonUrl, 300) : "",
  topic: ALL_TOPICS.includes(body.topic) ? body.topic : "product", segment: ALL_SEGMENTS.includes(body.segment) ? body.segment : "",
  // who gets it, narrowed further: not people with this label, and only people who joined from this place
  without: ALL_SEGMENTS.includes(body.without) && body.without !== body.segment ? body.without : "", source: /^[a-z0-9-]{1,30}$/.test(body.source || "") ? body.source : "",
  ...(body.theme && typeof body.theme === "object" ? { theme: cleanTheme(body.theme) } : {}),
});
const render = (c, unsubscribeUrl) => renderEmail({
  subject: c.subject, preheader: c.preheader || c.subject, heading: c.heading || c.subject, paragraphs: [],
  body: mdBody(c.body), ...(c.theme ? { theme: c.theme } : {}),
  ...(c.buttonLabel && c.buttonUrl ? { button: { label: c.buttonLabel, url: c.buttonUrl } } : {}),
  reason: "You are getting this because you joined the list at flexmywork.com.", siteUrl: SITE, unsubscribeUrl,
});
// A person who joined before sources were kept has none, and counts as "landing".
const audience = (c, id) => ({
  FilterExpression: "#s = :a AND contains(topics, :tp)" + (c.segment ? " AND contains(#g, :sg)" : "") + (c.without ? " AND (attribute_not_exists(#g) OR NOT contains(#g, :wo))" : "")
    + (c.source ? (c.source === "landing" ? " AND (#src = :src OR attribute_not_exists(#src))" : " AND #src = :src") : "") + (id ? " AND (attribute_not_exists(lastCampaign) OR lastCampaign <> :id)" : ""),
  ExpressionAttributeNames: { "#s": "status", ...(c.segment || c.without ? { "#g": "segments" } : {}), ...(c.source ? { "#src": "source" } : {}) },
  ExpressionAttributeValues: { ":a": "active", ":tp": c.topic, ...(c.segment ? { ":sg": c.segment } : {}), ...(c.without ? { ":wo": c.without } : {}), ...(c.source ? { ":src": c.source } : {}), ...(id ? { ":id": id } : {}) },
});
const countAudience = async (c, id) => (await scanAll({ TableName: TABLE, ProjectionExpression: "#s", ...audience(c, id) })).length;

export async function campaignRows() {
  const items = await scanAll({ TableName: TABLE, FilterExpression: "begins_with(email, :p)", ExpressionAttributeValues: { ":p": "#campaign#" } });
  return items.map(({ email, ...c }) => ({ id: email.slice("#campaign#".length), ...c })).sort((a, b) => b.id.localeCompare(a.id));
}
export const campaignList = async () => json(200, { ok: true, campaigns: await campaignRows(), topics: ALL_TOPICS, segments: ALL_SEGMENTS });
export async function campaignWrite(body) {
  const c = fields(body);
  if (c.subject.length < 3) return bad("Give the email a subject.");
  const now = new Date().toISOString();
  const id = body.id || `${now}#${randomUUID().slice(0, 8)}`, key = campaignKey(id);
  if (!key) return bad("Unknown newsletter.");
  const names = {}, values = { ":t": now, ":draft": "draft" };
  const set = Object.entries(c).map(([k, v]) => { names[`#${k}`] = k; values[`:${k}`] = v; return `#${k} = :${k}`; });
  try {
    await db.send(new UpdateCommand({
      TableName: TABLE, Key: { email: key }, UpdateExpression: `SET ${set.join(", ")}, updatedAt = :t, createdAt = if_not_exists(createdAt, :t), #st = if_not_exists(#st, :draft)`,
      ConditionExpression: "attribute_not_exists(#st) OR #st = :draft", ExpressionAttributeNames: { ...names, "#st": "state" }, ExpressionAttributeValues: values,
    }));
  } catch (err) { if (err?.name === "ConditionalCheckFailedException") return bad("This one was already sent. Copy it to write a new one."); throw err; }
  return json(200, { ok: true, id, audience: await countAudience(c) });
}
/** { topic, segment, without, source } gives how many people that is, out of everyone active. Nothing is saved. */
export async function campaignAudience(body) {
  const c = fields(body);
  const [audienceCount, active] = await Promise.all([countAudience(c), scanAll({ TableName: TABLE, ProjectionExpression: "#s", FilterExpression: "#s = :a AND NOT begins_with(email, :h)", ExpressionAttributeNames: { "#s": "status" }, ExpressionAttributeValues: { ":a": "active", ":h": "#" } })]);
  return json(200, { ok: true, audience: audienceCount, active: active.length });
}
export async function campaignPreview(body) {
  const c = fields(body);
  return json(200, { ok: true, html: render(c, `${SITE}/unsubscribe`).html, audience: await countAudience(c) });
}
const send = (to, mail, unsubscribeUrl) => ses.send(new SendEmailCommand({
  FromEmailAddress: FROM, Destination: { ToAddresses: [to] },
  Content: { Simple: {
    Subject: { Data: mail.subject, Charset: "UTF-8" }, Body: { Html: { Data: mail.html, Charset: "UTF-8" }, Text: { Data: mail.text, Charset: "UTF-8" } },
    ...(unsubscribeUrl ? { Headers: [{ Name: "List-Unsubscribe", Value: `<${unsubscribeUrl}>, <mailto:${REPLY_TO}?subject=unsubscribe>` }] } : {}),
  } },
}));
/** A test goes to the signed-in owner only. */
export async function campaignTest(body, who) {
  const key = campaignKey(body.id), c = key && await row(key);
  if (!c) return bad("Unknown newsletter.");
  if (!EMAIL_RE.test(who.email || "")) return bad("Your sign-in has no email address.");
  await send(who.email, render(c, `${SITE}/unsubscribe`));
  const testedAt = new Date().toISOString();   // the page asks for a test before the real send
  await db.send(new UpdateCommand({ TableName: TABLE, Key: { email: key }, UpdateExpression: "SET testedAt = :t", ConditionExpression: "attribute_exists(email)", ExpressionAttributeValues: { ":t": testedAt } }));
  return json(200, { ok: true, testedAt });
}
// One call sends for a few seconds and says how many are left; the page calls again until none are.
export async function campaignSend(body) {
  const key = campaignKey(body.id), c = key && await row(key);
  if (!c) return bad("Unknown newsletter.");
  if (c.state === "sent") return json(200, { ok: true, done: true, sent: c.sent || 0, failed: c.failed || 0, left: 0 });
  if ((await row("#settings"))?.emailsOff === true) return json(422, { ok: false, error: "All email is stopped. Start it under Email first." });
  const people = await scanAll({ TableName: TABLE, ProjectionExpression: "email, #t", ...audience(c, body.id), ExpressionAttributeNames: { ...audience(c).ExpressionAttributeNames, "#t": "token" } });
  // `expect` is how many people the page showed when the owner agreed. If the list moved since, stop and say so.
  if (Number.isInteger(body.expect) && (!c.state || c.state === "draft") && people.length !== body.expect) return json(422, { ok: false, error: `The audience is now ${people.length} people, not ${body.expect}. Look again, then send.` });
  const quota = (await ses.send(new GetAccountCommand({}))).SendQuota || {};
  if (people.length > (quota.Max24HourSend ?? 0) - (quota.SentLast24Hours ?? 0)) return json(422, { ok: false, error: "That is more than the email service allows today." });
  const started = Date.now(), now = () => new Date().toISOString();
  let sent = 0, failed = 0;
  for (const p of people) {
    if (Date.now() - started > SEND_SECONDS * 1000) break;
    const link = `${SITE}/unsubscribe?e=${encodeURIComponent(p.email)}&t=${encodeURIComponent(p.token || "")}`;
    try { await send(p.email, render(c, link), link); sent++; } catch (err) { failed++; console.error("campaign send error", err?.name || "error"); }   // never the address
    // marked either way, so one bad address cannot hold the send in a loop
    await db.send(new UpdateCommand({ TableName: TABLE, Key: { email: p.email }, UpdateExpression: "SET lastCampaign = :id, lastSentAt = :t, lastEmail = :e, mails = list_append(if_not_exists(mails, :none), :m) ADD sentCount :one", ExpressionAttributeValues: { ":id": body.id, ":t": now(), ":e": c.subject.slice(0, 60), ":one": 1, ":none": [], ":m": [{ at: now(), subject: c.subject, kind: "newsletter" }] }, ConditionExpression: "attribute_exists(email)" })).catch((err) => { if (err?.name !== "ConditionalCheckFailedException") throw err; });
    await new Promise((r) => setTimeout(r, SEND_GAP_MS));
  }
  const left = people.length - sent - failed, done = left === 0;
  const out = await db.send(new UpdateCommand({
    TableName: TABLE, Key: { email: key }, UpdateExpression: "SET #st = :st, sentAt = :t, startedAt = if_not_exists(startedAt, :b), #au = if_not_exists(#au, :n) ADD sent :s, failed :f",
    ExpressionAttributeNames: { "#st": "state", "#au": "audience" }, ExpressionAttributeValues: { ":st": done ? "sent" : "sending", ":t": now(), ":b": new Date(started).toISOString(), ":n": people.length, ":s": sent, ":f": failed }, ReturnValues: "ALL_NEW",
  }));
  return json(200, { ok: true, done, left, sent: out.Attributes?.sent || 0, failed: out.Attributes?.failed || 0 });
}
export async function campaignRemove(body) {
  const key = campaignKey(body.id), c = key && await row(key);
  if (!c) return bad("Unknown newsletter.");
  if (c.state !== "draft") return bad("Only a draft can be deleted. Sent ones are the record of what went out.");
  await db.send(new DeleteCommand({ TableName: TABLE, Key: { email: key } }));
  return json(200, { ok: true });
}

/** { id, on } puts a newsletter in the archive, or takes it out. It stays in the table as the record of what went out. */
export async function campaignArchive(body) {
  const key = campaignKey(body.id);
  if (!key) return bad("Unknown newsletter.");
  try { await db.send(new UpdateCommand({ TableName: TABLE, Key: { email: key }, ConditionExpression: "attribute_exists(email)", UpdateExpression: "SET archived = :on", ExpressionAttributeValues: { ":on": body.on !== false } })); }
  catch (err) { if (err?.name === "ConditionalCheckFailedException") return bad("Unknown newsletter."); throw err; }
  return json(200, { ok: true, archived: body.on !== false });
}
// What is known about one newsletter that went out. We count what we did ourselves: how many it was meant
// for, how many the email service took and how many it refused. The email service does not tell us, per
// newsletter, who got it, who opened it or whose mailbox sent it back, so none of that is here.
// `left` is the people who unsubscribed after it, where it is still the last newsletter they got.
// `mailDay(day)` (optional, from handler.mjs) gives the email service's own numbers for that whole day.
export async function campaignReport(body, { mailDay } = {}) {
  const key = campaignKey(body.id), c = key && await row(key);
  if (!c) return bad("Unknown newsletter.");
  if (c.state !== "sent" && c.state !== "sending") return bad("This one has not been sent yet.");
  const since = c.startedAt || c.sentAt || "";
  const gone = await scanAll({ TableName: TABLE, ProjectionExpression: "unsubscribedAt", FilterExpression: "lastCampaign = :id AND #s = :u", ExpressionAttributeNames: { "#s": "status" }, ExpressionAttributeValues: { ":id": body.id, ":u": "unsubscribed" } });
  const sentDay = String(c.sentAt || "").slice(0, 10);
  let day = null;
  if (mailDay && /^\d{4}-\d{2}-\d{2}$/.test(sentDay)) try { day = await mailDay(sentDay); } catch (err) { console.error("campaign day error", err?.name || "error"); }
  return json(200, { ok: true, report: { state: c.state, audience: typeof c.audience === "number" ? c.audience : null, sent: c.sent || 0, failed: c.failed || 0, startedAt: c.startedAt || null, sentAt: c.sentAt || null, testedAt: c.testedAt || null,
    left: gone.filter((p) => String(p.unsubscribedAt || "") >= since).length, sentDay: sentDay || null, day } });
}

// ---- Answering a contact message ----
// The answer is written in the console's writer (Markdown), goes out from admin@flexmywork.com and is kept with
// the message. `done: true` also closes the conversation. What the person writes
// back arrives in that mailbox, not here.
export async function messageReply(body) {
  const text = answerOf(body), m = await messageOf(body);
  if (!m) return bad("Unknown message.");
  if (text.length < 2) return bad("Write your answer first.");
  const mail = replyMail((await row("#email#reply")) || {}, { name: m.name, answer: text, date: String(m.createdAt).slice(0, 10), message: m.message });
  await ses.send(new SendEmailCommand({
    FromEmailAddress: FROM, Destination: { ToAddresses: [m.email] }, ReplyToAddresses: [REPLY_TO],
    Content: { Simple: { Subject: { Data: mail.subject, Charset: "UTF-8" }, Body: { Html: { Data: mail.html, Charset: "UTF-8" }, Text: { Data: mail.text, Charset: "UTF-8" } } } },
  }));
  const at = new Date().toISOString();
  await db.send(new UpdateCommand({
    TableName: CONTACT_TABLE, Key: { id: body.id }, UpdateExpression: "SET #s = :s, updatedAt = :t, replies = list_append(if_not_exists(replies, :none), :r)",
    ExpressionAttributeNames: { "#s": "status" }, ExpressionAttributeValues: { ":s": body.done === true ? "done" : "answered", ":t": at, ":none": [], ":r": [{ at, text }] },
  }));
  return json(200, { ok: true, state: body.done === true ? "done" : "answered", reply: { at, text } });
}
const answerOf = (body) => String(body.text ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim().slice(0, 5000);
async function messageOf(body) {
  if (typeof body.id !== "string" || body.id.length > 80 || body.id.startsWith("#")) return null;
  const m = (await db.send(new GetCommand({ TableName: CONTACT_TABLE, Key: { id: body.id } }))).Item;
  return m?.createdAt && EMAIL_RE.test(m.email || "") ? m : null;
}
/** { id, text } gives the email an answer would be, without sending it. */
export async function messagePreview(body) {
  const m = await messageOf(body);
  if (!m) return bad("Unknown message.");
  return json(200, { ok: true, html: replyMail((await row("#email#reply")) || {}, { name: m.name, answer: answerOf(body) || "Your answer shows here.", date: String(m.createdAt).slice(0, 10), message: m.message }).html });
}

// ---- The roadmap and changelog: roadmap.mjs ----
export { boardRows, contentRead, contentWrite } from "./roadmap.mjs";
const slug = (s) => clean(s, 60).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);

// ---- Pictures ----
// Stored beside the site as flexmywork.com/media/<year>/<month>/<name>, with a name made from the words
// you give (good for search) and a long cache time. Site deploys leave this folder alone.
const TYPES = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };
export const PICTURE_TYPES = TYPES;
// A film travels in the same request as a picture, and the function takes about 6 MB of text in one: 4 MB as a
// file. Anything longer goes on YouTube and is added by its address.
export const FILE_TYPES = { ...TYPES, "video/mp4": "mp4" }, MAX_FILE = 4 * 1024 * 1024;
/** Keeps one picture in the library and gives back its address. `data` is the file itself. */
export async function storePicture({ name, type, data }) {
  const now = new Date().toISOString();
  const key = `media/${now.slice(0, 4)}/${now.slice(5, 7)}/${slug(String(name || "").replace(/\.[a-z0-9]+$/i, "")) || "picture"}-${randomUUID().slice(0, 6)}.${FILE_TYPES[type]}`;
  await s3.send(new PutObjectCommand({ Bucket: MEDIA_BUCKET, Key: key, Body: data, ContentType: type, CacheControl: "public,max-age=31536000,immutable" }));
  return `${SITE}/${key}`;
}
// Where a picture is used: every post, newsletter, changelog entry and email whose words hold its address.
// A newsletter that was sent counts too: the picture is still in people's inboxes.
const MEDIA_URL = /^https:\/\/flexmywork\.com\/(media\/[A-Za-z0-9][A-Za-z0-9/_.-]*)$/;
const mediaKey = (url) => { const m = MEDIA_URL.exec(String(url || "")); return m && !m[1].includes("..") ? m[1] : null; };
async function mediaUses() {
  const rows = await scanAll({ TableName: TABLE, FilterExpression: "begins_with(email, :p) OR begins_with(email, :c) OR begins_with(email, :e) OR email = :b OR begins_with(email, :te) OR begins_with(email, :co)",
    ExpressionAttributeValues: { ":p": "#post#", ":c": "#campaign#", ":e": "#email#", ":b": "#content", ":te": "#template#", ":co": "#component#" } });
  const docs = [];
  for (const r of rows) {
    const k = String(r.email);
    if (k.startsWith("#post#")) docs.push({ kind: "post", section: "blog", id: k.slice(6), title: clean(r.title, 80) || k.slice(6), text: `${r.cover || ""}\n${r.body || ""}` });
    else if (k.startsWith("#campaign#")) docs.push({ kind: "newsletter", section: "newsletter", id: k.slice(10), title: clean(r.subject, 80) || "No subject", text: String(r.body || ""), sent: r.state === "sent" || r.state === "sending" });
    else if (k.startsWith("#email#")) docs.push({ kind: "email", section: "templates", id: k.slice(7), title: `The ${k.slice(7)} email`, text: String(r.body || "") });
    else if (k.startsWith("#template#")) docs.push({ kind: "template", section: "templates", id: k.slice(10), title: clean(r.name, 80), text: String(r.body || "") });
    else if (k.startsWith("#component#")) docs.push({ kind: "component", section: "templates", id: k.slice(11), title: clean(r.name, 80), text: String(r.body || "") });
    else {
      for (const c of safeList(r.cards)) docs.push({ kind: "roadmap", section: "roadmap", id: c.id || "", title: clean(c.title, 80), text: `${c.cover || ""}\n${c.video || ""}\n${c.details || ""}` });
      for (const e of [...safeList(r.drafts), ...(r.releases ? safeList(r.releases) : safeBoard(r.board).changelog || [])]) docs.push({ kind: "changelog", section: "changelog", id: e.id || "", title: clean(e.title, 80), text: `${e.cover || ""}\n${e.video || ""}\n${e.body || ""}\n${[...(e.pictures || []).map((p) => p.url), ...(e.items || []).flatMap((i) => [i.cover, i.video])].filter(Boolean).join("\n")}` });
    }
  }
  return (url) => docs.filter((d) => d.text.includes(url)).map(({ text, ...d }) => d);
}
const safeList = (v) => { try { const l = JSON.parse(v || "[]"); return Array.isArray(l) ? l : []; } catch { return []; } };
const safeBoard = (v) => { try { return JSON.parse(v || "{}") || {}; } catch { return {}; } };
const altsOf = (r) => { try { const a = JSON.parse(r?.alts || "{}"); return a && typeof a === "object" && !Array.isArray(a) ? a : {}; } catch { return {}; } };
// Folders, tags and films on YouTube are kept in the same row as the words of the pictures. A file never moves:
// a folder is only a name it is shown under, so no address in a post can break.
const metaOf = (r) => { try { const m = JSON.parse(r?.meta || "{}"); return m && typeof m === "object" && !Array.isArray(m) ? m : {}; } catch { return {}; } };
const videosOf = (r) => safeList(r?.videos).filter((v) => /^[A-Za-z0-9_-]{11}$/.test(v?.id || ""));
const folderOf = (v) => clean(String(v ?? "").replace(/\s+/g, " "), 40), tagsOf = (v) => [...new Set((Array.isArray(v) ? v : []).map((t) => clean(String(t).replace(/\s+/g, " "), 24)).filter(Boolean))].slice(0, 10);
const videoShape = (v, uses) => ({ id: v.id, url: `https://www.youtube.com/watch?v=${v.id}`, embed: `https://www.youtube-nocookie.com/embed/${v.id}`, thumb: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`, title: v.title || "", folder: v.folder || "", tags: v.tags || [], at: v.at || null, usedIn: uses ? uses(v.id).slice(0, 12) : null });
const keepLibrary = (set) => db.send(new UpdateCommand({ TableName: TABLE, Key: { email: "#admin#media" }, UpdateExpression: `SET ${Object.keys(set).map((k) => `${k} = :${k}`).join(", ")}, updatedAt = :t`, ExpressionAttributeValues: { ...Object.fromEntries(Object.entries(set).map(([k, v]) => [`:${k}`, JSON.stringify(v)])), ":t": new Date().toISOString() } }));
export async function mediaList() {
  const [out, uses, kept] = await Promise.all([s3.send(new ListObjectsV2Command({ Bucket: MEDIA_BUCKET, Prefix: "media/", MaxKeys: 500 })),
    mediaUses().catch((err) => { console.error("media uses error", err?.name || "error"); return null; }), row("#admin#media").catch(() => null)]);
  const alts = altsOf(kept), meta = metaOf(kept), videos = videosOf(kept).map((v) => videoShape(v, uses)).sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const files = (out.Contents || []).filter((o) => !o.Key.endsWith("/")).sort((a, b) => new Date(b.LastModified) - new Date(a.LastModified))
    .map((o) => { const url = `${SITE}/${o.Key}`; return { url, name: o.Key.split("/").pop(), bytes: o.Size, at: o.LastModified, alt: alts[o.Key] || "", usedIn: uses ? uses(url).slice(0, 12) : null, kind: o.Key.endsWith(".mp4") ? "film" : "picture", folder: meta[o.Key]?.folder || "", tags: meta[o.Key]?.tags || [] }; });
  const all = [...files, ...videos], names = (pick) => [...new Set(all.flatMap(pick).filter(Boolean))].sort();
  return json(200, { ok: true, files, videos, folders: names((x) => x.folder), tags: names((x) => x.tags), more: out.IsTruncated === true, limits: { bytes: MAX_FILE, types: Object.keys(FILE_TYPES) } });
}
/** The library as rows for the search: names, words, folders and tags. */
export async function mediaRows() {
  const [out, kept] = await Promise.all([s3.send(new ListObjectsV2Command({ Bucket: MEDIA_BUCKET, Prefix: "media/", MaxKeys: 500 })), row("#admin#media")]), alts = altsOf(kept), meta = metaOf(kept);
  return [...(out.Contents || []).filter((o) => !o.Key.endsWith("/")).map((o) => ({ id: `${SITE}/${o.Key}`, name: o.Key.split("/").pop(), alt: alts[o.Key] || "", folder: meta[o.Key]?.folder || "", tags: meta[o.Key]?.tags || [], kind: o.Key.endsWith(".mp4") ? "Film" : "Picture" })),
    ...videosOf(kept).map((v) => ({ id: v.id, name: v.title || v.id, alt: "", folder: v.folder || "", tags: v.tags || [], kind: "Video" }))];
}
/** { url, folder?, tags? } puts a file in a folder and gives it tags. What is left out stays. */
export async function mediaSet(body) {
  const key = mediaKey(body.url);
  if (!key) return bad("Unknown picture.");
  const kept = await row("#admin#media"), meta = metaOf(kept), old = meta[key] || {}, next = { folder: body.folder === undefined ? old.folder || "" : folderOf(body.folder), tags: body.tags === undefined ? old.tags || [] : tagsOf(body.tags) };
  if (next.folder || next.tags.length) meta[key] = next; else delete meta[key];
  if (Object.keys(meta).length > 1000) return bad("Too many files are sorted. Delete one you no longer use.");
  await keepLibrary({ meta });
  return json(200, { ok: true, ...next });
}
/** { url, title?, folder?, tags? } keeps a YouTube address in the library. The same one again changes it. */
export async function mediaVideo(body) {
  const id = youtube(body.url);
  if (!id) return bad("That is not the address of a YouTube video.");
  const videos = videosOf(await row("#admin#media")), old = videos.find((v) => v.id === id);
  if (!old && videos.length >= 300) return bad("Keep 300 videos at most.");
  const v = { id, title: body.title === undefined ? old?.title || "" : clean(String(body.title).replace(/\s+/g, " "), 120), folder: body.folder === undefined ? old?.folder || "" : folderOf(body.folder), tags: body.tags === undefined ? old?.tags || [] : tagsOf(body.tags), at: old?.at || new Date().toISOString() };
  await keepLibrary({ videos: [...videos.filter((x) => x.id !== id), v] });
  return json(200, { ok: true, video: videoShape(v) });
}
/** { id } takes a video out of the library. It stays on YouTube, and in the posts that show it. */
export async function mediaVideoRemove(body) {
  const videos = videosOf(await row("#admin#media"));
  if (!videos.some((v) => v.id === body.id)) return bad("Unknown video.");
  await keepLibrary({ videos: videos.filter((v) => v.id !== body.id) });
  return json(200, { ok: true });
}
/** { url, alt } keeps the words for a picture: what it shows. They are offered wherever the picture is next used. */
export async function mediaAlt(body) {
  const key = mediaKey(body.url);
  if (!key) return bad("Unknown picture.");
  const alts = altsOf(await row("#admin#media")), alt = clean(String(body.alt ?? "").replace(/\s+/g, " "), 160);
  if (alt) alts[key] = alt; else delete alts[key];
  if (Object.keys(alts).length > 600) return bad("Too many pictures have words. Delete a picture you no longer use.");
  await db.send(new UpdateCommand({ TableName: TABLE, Key: { email: "#admin#media" }, UpdateExpression: "SET alts = :a, updatedAt = :t", ExpressionAttributeValues: { ":a": JSON.stringify(alts), ":t": new Date().toISOString() } }));
  return json(200, { ok: true, alt });
}
/** { url } deletes a picture nothing uses. One that is used needs `force: true`: its places will show a gap. */
export async function mediaRemove(body) {
  const key = mediaKey(body.url);
  if (!key) return bad("Unknown picture.");
  const used = (await mediaUses())(body.url);
  if (used.length && body.force !== true) return json(422, { ok: false, error: `This picture is used in ${used.length} ${used.length === 1 ? "place" : "places"}. Take it out of them first, or delete it anyway.`, usedIn: used.slice(0, 12) });
  await s3.send(new DeleteObjectCommand({ Bucket: MEDIA_BUCKET, Key: key }));
  const kept = await row("#admin#media"), alts = altsOf(kept), meta = metaOf(kept);
  if (meta[key]) { delete meta[key]; await keepLibrary({ meta }); }
  if (alts[key]) { delete alts[key]; await db.send(new UpdateCommand({ TableName: TABLE, Key: { email: "#admin#media" }, UpdateExpression: "SET alts = :a", ExpressionAttributeValues: { ":a": JSON.stringify(alts) } })); }
  return json(200, { ok: true, wasUsedIn: used.length });
}
export async function mediaUpload(body) {
  if (!FILE_TYPES[body.type]) return bad("Only PNG, JPG, WebP and GIF pictures, and MP4 films.");
  const data = Buffer.from(String(body.data || ""), "base64"), film = body.type === "video/mp4";
  if (data.length < 50 || data.length > MAX_FILE) return bad(film ? "The film must be under 4 MB. Put a longer one on YouTube and add its address." : "The picture must be under 4 MB.");
  if (film && data.toString("latin1", 4, 8) !== "ftyp") return bad("That file is not an MP4 film.");
  const url = await storePicture({ name: body.name, type: body.type, data });
  if (body.folder || body.tags) await mediaSet({ url, folder: body.folder, tags: body.tags });
  return json(200, { ok: true, url });
}

// ---- The emails we send by ourselves ----
// Layout and pictures stay as designed; the words can be changed. Each email keeps its changes in one
// row, `#email#<id>`, which is read where that email is sent. An empty field keeps the original words.
// A field is a `line`, `paragraphs` (plain text, an empty line between two) or `body`: Markdown from the
// console's writer, read by md.mjs. `placeholders` are the words in {braces} that are filled in when the
// email is sent; each has a sample value for the preview and the test.
const paras = (v) => String(v ?? "").split(/\n\s*\n/).map((x) => clean(x.replace(/\s+/g, " "), 900)).filter(Boolean).slice(0, 8);
const markdown = (v, max) => String(v ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim().slice(0, max);
const line = (key, label, max) => ({ key, label, kind: "line", max }), block = (key, label) => ({ key, label, kind: "paragraphs", max: 4000 }), words = (key, label) => ({ key, label, kind: "body", max: 8000 });
// a body saved before the writer was here is a list of paragraphs
const bodyOf = (saved, base) => (saved?.body ? saved.body : Array.isArray(saved?.paragraphs) && saved.paragraphs.length ? saved.paragraphs.join("\n\n") : base);

// The reply to a contact message. The person's name and message are theirs, so they go in as plain words:
// nothing they typed can become a link or a heading in our email.
const REPLY_WORDS = { subject: "Re: your message to Flexmywork", body: "Hi {name},\n\n{answer}\n\nFlexmywork" };
const REPLY_SAMPLE = { name: "Sam", answer: "Thank you for writing. It opens on 1 January.\n\nYou are on the list, so you will hear first.", date: "2027-01-02", message: "When does it open?\nAnd can I bring my old resume?" };
const flat = (t) => String(t ?? "").replace(/[\[\]()*_`#>!|\\]/g, " ").replace(/:::/g, " ").replace(/\s+/g, " ").trim();
/** `number` (a case, like #123) goes in the subject; `subject` and `theme` are for one answer only. */
export function replyMail(saved, { name, answer, date, message, number = "", subject: own = "", theme }) {
  const base = saved?.body || (saved?.greeting || saved?.signoff ? `${saved.greeting || "Hi {name},"}\n\n{answer}\n\n${saved.signoff || "Flexmywork"}` : REPLY_WORDS.body);
  const fill = (t) => t.replace(/\{(name|first|date|number)\}/g, (_, k) => ({ name: flat(name) || "there", first: flat(name).split(" ")[0] || "there", date: flat(date), number })[k]);
  const body = fill(base.includes("{answer}") ? base : base + "\n\n{answer}").replace(/\{answer\}/g, () => String(answer ?? "").trim());   // the answer is Markdown from the writer, and never left out
  const quoted = String(message ?? "").split("\n").map((l) => `> ${flat(l)}`).join("\n");
  const said = clean(own || fill(saved?.subject || REPLY_WORDS.subject), 130), subject = number && !said.includes(number) ? `${said} (${number})` : said;
  return renderEmail({ subject, preheader: flat(answer).slice(0, 140), heading: "", paragraphs: [], body: mdBody(`${body}\n\n---\n\nYou wrote on ${flat(date)}:\n\n${quoted}`), ...(theme ? { theme } : {}),
    reason: "You are getting this because you wrote to us at flexmywork.com.", siteUrl: SITE });
}

const TEMPLATES = [
  { id: "welcome", name: "Welcome", when: "Sent once, by itself, when someone joins the list.",
    fields: [line("subject", "Subject", 150), line("preheader", "Preview line, shown beside the subject in the inbox", 200), line("heading", "Big line at the top", 120), words("body", "Opening words"), block("noteParagraphs", "The note from the founder")],
    base: () => { const b = welcomeParts({ siteUrl: SITE }); return { subject: b.subject, preheader: b.preheader, heading: b.heading, body: b.paragraphs.join("\n\n"), noteParagraphs: b.note.paragraphs }; },
    mail: (edit) => renderWelcomeEmail({ siteUrl: SITE, unsubscribeUrl: `${SITE}/unsubscribe`, edit }) },
  { id: "update", name: "Product update", when: "The ready-made update, sent by hand with scripts/newsletter.mjs. Newsletters written in the console do not use it.",
    fields: [line("subject", "Subject", 150), line("preheader", "Preview line, shown beside the subject in the inbox", 200), line("heading", "Big line at the top", 120), words("body", "The words"), line("buttonLabel", "Words on the button", 40)],
    base: () => { const b = updateParts({ siteUrl: SITE }); return { subject: b.subject, preheader: b.preheader, heading: b.heading, body: b.paragraphs.join("\n\n"), buttonLabel: b.button.label }; },
    mail: (edit) => renderUpdateEmail({ siteUrl: SITE, unsubscribeUrl: `${SITE}/unsubscribe`, edit }) },
  { id: "reply", name: "Reply to a message", when: "Sent when you answer a contact message from the console. What they wrote is added under it by itself.",
    fields: [line("subject", "Subject", 150), words("body", "The words around your answer")],
    placeholders: [{ key: "name", label: "{name}: the person's name", sample: REPLY_SAMPLE.name }, { key: "answer", label: "{answer}: what you write to them", sample: REPLY_SAMPLE.answer, long: true },
      { key: "date", label: "{date}: the day they wrote", sample: REPLY_SAMPLE.date }, { key: "message", label: "Their message, quoted at the end", sample: REPLY_SAMPLE.message, long: true }],
    base: () => ({ ...REPLY_WORDS }),
    mail: (edit, sample) => replyMail(edit, { ...REPLY_SAMPLE, ...sample }) },
];
const template = (id) => TEMPLATES.find((t) => t.id === id);
const editOf = (t, values) => Object.fromEntries(t.fields.map((f) => [f.key, f.kind === "paragraphs" ? paras(values?.[f.key]) : f.kind === "body" ? markdown(values?.[f.key], f.max) : clean(values?.[f.key], f.max)]));
const samplesOf = (t, given) => Object.fromEntries((t.placeholders || []).map((p) => [p.key, markdown(given?.[p.key], 2000) || p.sample]));
const isSet = (v) => (Array.isArray(v) ? v.length > 0 : !!v);
export async function templateRead() {
  const templates = await Promise.all(TEMPLATES.map(async (t) => {
    const saved = (await row(`#email#${t.id}`)) || {}, base = t.base();
    const value = (f) => { const v = f.kind === "body" ? bodyOf(saved, base.body) : isSet(saved[f.key]) ? saved[f.key] : base[f.key]; return Array.isArray(v) ? v.join("\n\n") : v; };
    return { id: t.id, name: t.name, when: t.when, changed: !!saved.updatedAt, updatedAt: saved.updatedAt || null, html: t.mail(saved, samplesOf(t)).html,
      placeholders: t.placeholders || [], fields: t.fields.map((f) => ({ ...f, value: value(f), original: Array.isArray(base[f.key]) ? base[f.key].join("\n\n") : base[f.key] })) };
  }));
  return json(200, { ok: true, templates });
}
export async function templatePreview(body) {
  const t = template(body.id);
  return t ? json(200, { ok: true, html: t.mail(editOf(t, body.values), samplesOf(t, body.samples)).html }) : bad("Unknown email.");
}
/** A test of the words on the page, saved or not, to the signed-in owner only. */
export async function templateTest(body, who) {
  const t = template(body.id);
  if (!t) return bad("Unknown email.");
  if (!EMAIL_RE.test(who?.email || "")) return bad("Your sign-in has no email address.");
  // `saved: true` sends the email as it goes out today, from Email settings, without opening the template
  const mail = body.saved === true ? t.mail((await row(`#email#${t.id}`)) || {}, samplesOf(t)) : t.mail(editOf(t, body.values), samplesOf(t, body.samples));
  await send(who.email, { ...mail, subject: `[Test] ${mail.subject}`.slice(0, 160) });
  return json(200, { ok: true });
}
export async function templateWrite(body) {
  const t = template(body.id);
  if (!t) return bad("Unknown email.");
  const e = editOf(t, body.reset === true ? {} : body.values), names = { "#p": "paragraphs" }, values = { ":t": body.reset === true ? "" : new Date().toISOString(), ":none": [] };
  t.fields.forEach((f, i) => { names[`#f${i}`] = f.key; values[`:v${i}`] = e[f.key]; });
  // an email with a body keeps no older list of paragraphs beside it
  const old = t.fields.some((f) => f.kind === "body") ? ", #p = :none" : "";
  if (!old) { delete names["#p"]; delete values[":none"]; }
  await db.send(new UpdateCommand({ TableName: TABLE, Key: { email: `#email#${t.id}` }, UpdateExpression: `SET updatedAt = :t, ${t.fields.map((_, i) => `#f${i} = :v${i}`).join(", ")}${old}${t.id === "reply" ? " REMOVE greeting, signoff" : ""}`, ExpressionAttributeNames: names, ExpressionAttributeValues: values }));
  return templateRead();
}
