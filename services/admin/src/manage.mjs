// The parts of the admin API that change things: people on the list, newsletters, replies to messages,
// the roadmap and changelog, and pictures. The token and group are checked in handler.mjs before any of
// these run. Email addresses are returned here, to the owner only, because managing a list needs them;
// they are never written to the log.
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, DeleteCommand, GetCommand, ScanCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { SESv2Client, GetAccountCommand, SendEmailCommand } from "@aws-sdk/client-sesv2";
import { S3Client, ListObjectsV2Command, PutObjectCommand } from "@aws-sdk/client-s3";
import { randomUUID } from "node:crypto";
import { renderEmail } from "../../api/src/emails/layout.mjs";
import { mdBody } from "../../api/src/emails/md.mjs";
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
    TableName: TABLE, FilterExpression: "attribute_exists(#s)", ExpressionAttributeNames: { "#s": "status", "#g": "segments", "#src": "source" },
    ProjectionExpression: "email, #s, topics, #g, createdAt, #src, wall, sentCount, lastSentAt, lastEmail, unsubscribedAt",
  });
  return items.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 5000).map((p) => ({
    email: p.email, status: p.status, topics: [...(p.topics || [])], segments: [...(p.segments || [])], joined: p.createdAt, source: p.source || "landing",
    note: !!p.wall, sent: p.sentCount || 0, lastSentAt: p.lastSentAt || null, lastEmail: p.lastEmail || null, leftAt: p.unsubscribedAt || null,
  }));
}
export const peopleList = async () => json(200, { ok: true, people: await peopleRows(), topics: ALL_TOPICS, segments: ALL_SEGMENTS });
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

// ---- Newsletters written in the console ----
// One row each, key `#campaign#<time>#<id>`. A person's row remembers the last campaign sent to them
// (`lastCampaign`), so a send can stop and go on later without anyone getting it twice.
const campaignKey = (id) => (typeof id === "string" && /^[0-9TZ:.\-]{20,30}#[a-f0-9]{8}$/.test(id) ? `#campaign#${id}` : null);
const fields = (body) => ({
  subject: clean(body.subject, 150), preheader: clean(body.preheader, 200), heading: clean(body.heading, 120),
  body: String(body.body ?? "").slice(0, 20000), buttonLabel: clean(body.buttonLabel, 40), buttonUrl: /^https:\/\//.test(body.buttonUrl || "") ? clean(body.buttonUrl, 300) : "",
  topic: ALL_TOPICS.includes(body.topic) ? body.topic : "product", segment: ALL_SEGMENTS.includes(body.segment) ? body.segment : "",
});
const render = (c, unsubscribeUrl) => renderEmail({
  subject: c.subject, preheader: c.preheader || c.subject, heading: c.heading || c.subject, paragraphs: [],
  body: mdBody(c.body),
  ...(c.buttonLabel && c.buttonUrl ? { button: { label: c.buttonLabel, url: c.buttonUrl } } : {}),
  reason: "You are getting this because you joined the list at flexmywork.com.", siteUrl: SITE, unsubscribeUrl,
});
const audience = (c, id) => ({
  FilterExpression: "#s = :a AND contains(topics, :tp)" + (c.segment ? " AND contains(#g, :sg)" : "") + (id ? " AND (attribute_not_exists(lastCampaign) OR lastCampaign <> :id)" : ""),
  ExpressionAttributeNames: { "#s": "status", ...(c.segment ? { "#g": "segments" } : {}) },
  ExpressionAttributeValues: { ":a": "active", ":tp": c.topic, ...(c.segment ? { ":sg": c.segment } : {}), ...(id ? { ":id": id } : {}) },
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
  return json(200, { ok: true });
}
// One call sends for a few seconds and says how many are left; the page calls again until none are.
export async function campaignSend(body) {
  const key = campaignKey(body.id), c = key && await row(key);
  if (!c) return bad("Unknown newsletter.");
  if (c.state === "sent") return json(200, { ok: true, done: true, sent: c.sent || 0, failed: c.failed || 0, left: 0 });
  if ((await row("#settings"))?.emailsOff === true) return json(422, { ok: false, error: "All email is stopped. Start it under Email first." });
  const people = await scanAll({ TableName: TABLE, ProjectionExpression: "email, #t", ...audience(c, body.id), ExpressionAttributeNames: { ...audience(c).ExpressionAttributeNames, "#t": "token" } });
  const quota = (await ses.send(new GetAccountCommand({}))).SendQuota || {};
  if (people.length > (quota.Max24HourSend ?? 0) - (quota.SentLast24Hours ?? 0)) return json(422, { ok: false, error: "That is more than the email service allows today." });
  const started = Date.now(), now = () => new Date().toISOString();
  let sent = 0, failed = 0;
  for (const p of people) {
    if (Date.now() - started > SEND_SECONDS * 1000) break;
    const link = `${SITE}/unsubscribe?e=${encodeURIComponent(p.email)}&t=${encodeURIComponent(p.token || "")}`;
    try { await send(p.email, render(c, link), link); sent++; } catch (err) { failed++; console.error("campaign send error", err?.name || "error"); }   // never the address
    // marked either way, so one bad address cannot hold the send in a loop
    await db.send(new UpdateCommand({ TableName: TABLE, Key: { email: p.email }, UpdateExpression: "SET lastCampaign = :id, lastSentAt = :t, lastEmail = :e ADD sentCount :one", ExpressionAttributeValues: { ":id": body.id, ":t": now(), ":e": c.subject.slice(0, 60), ":one": 1 } }));
    await new Promise((r) => setTimeout(r, SEND_GAP_MS));
  }
  const left = people.length - sent - failed, done = left === 0;
  const out = await db.send(new UpdateCommand({
    TableName: TABLE, Key: { email: key }, UpdateExpression: "SET #st = :st, sentAt = :t ADD sent :s, failed :f",
    ExpressionAttributeNames: { "#st": "state" }, ExpressionAttributeValues: { ":st": done ? "sent" : "sending", ":t": now(), ":s": sent, ":f": failed }, ReturnValues: "ALL_NEW",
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

// ---- The roadmap and changelog ----
// Kept as one row, `#content`; the public API hands it to the site. Empty means: show what the site was built with.
// The roadmap, and the published changelog entries, are in `board`; that is all the public API hands out.
// Changelog entries still being written are kept beside it, in `drafts`, and never leave this API.
const STATES = ["later", "planned", "building"], CARD_TYPES = ["feature", "bug", "improvement", "idea"], TAGS = ["new", "improved", "fixed"];
const KIND_OF = { feature: "plan", improvement: "plan", bug: "fix", idea: "idea" }, TYPE_OF = { plan: "feature", fix: "bug", idea: "idea" };   // `kind` is what the site was first built with
const slug = (s) => clean(s, 60).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
const LOG_PIC = /!\[([^\]]*)\]\((https:\/\/flexmywork\.com\/media\/[A-Za-z0-9][A-Za-z0-9/_.-]*)(?:#wide)?\)/g;
// what the public page shows of an entry's words: plain lines, and the pictures on their own
const pointsOf = (md) => md.replace(LOG_PIC, "").split("\n").map((l) => l.replace(/^\s*(#{1,4}|[-*]|\d+\.|>)\s+/, "").replace(/\[([^\]]+)\]\([^)\s]*\)/g, "$1").replace(/[*`]/g, "")).filter((l) => !/^\s*(-{3,}|\|.*)?\s*$/.test(l)).map((l) => clean(l, 240)).filter(Boolean).slice(0, 12);
const merged = (c) => { const board = c?.board ? JSON.parse(c.board) : null, drafts = c?.drafts ? JSON.parse(c.drafts) : []; return board && { roadmap: board.roadmap, changelog: [...drafts, ...(board.changelog || []).map((x) => ({ ...x, status: "published" }))].sort((a, b) => String(b.date).localeCompare(String(a.date))) }; };
/** The roadmap and every changelog entry, drafts too: what the console's search reads. */
export const boardRows = async () => merged(await row("#content"));
export async function contentRead() {
  const c = await row("#content");
  const votes = (await row("#votes")) || {};
  return json(200, { ok: true, board: merged(c), updatedAt: c?.updatedAt || null, votes: Object.fromEntries(Object.entries(votes).filter(([k, v]) => k !== "email" && typeof v === "number")) });
}
export async function contentWrite(body) {
  if (!Array.isArray(body.roadmap) || !Array.isArray(body.changelog) || body.roadmap.length > 60 || body.changelog.length > 100) return bad("That could not be saved.");
  const ids = new Set();
  const unique = (base) => { let id = base || "card", n = 2; while (ids.has(id)) id = `${base}-${n++}`; ids.add(id); return id; };
  const roadmap = body.roadmap.map((c) => { const type = CARD_TYPES.includes(c.type) ? c.type : TYPE_OF[c.kind] || "feature";
    return { id: unique(/^[a-z0-9-]{2,40}$/.test(c.id || "") ? c.id : slug(c.title)), title: clean(c.title, 80), note: clean(c.note, 240), kind: KIND_OF[type], type, state: STATES.includes(c.state) ? c.state : "planned", release: clean(c.release, 40) }; }).filter((c) => c.title);
  ids.clear();
  const entries = body.changelog.map((s) => {
    const text = String(s.body ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim().slice(0, 6000);
    const pictures = [...text.matchAll(LOG_PIC)].slice(0, 8).map((m) => ({ url: m[2], alt: clean(m[1], 160) })).filter((p) => !p.url.includes(".."));
    return { id: unique(/^[a-z0-9-]{2,40}$/.test(s.id || "") ? s.id : slug(s.title)), date: /^\d{4}-\d{2}-\d{2}$/.test(s.date || "") ? s.date : new Date().toISOString().slice(0, 10), title: clean(s.title, 100),
      points: text ? pointsOf(text) : (Array.isArray(s.points) ? s.points : []).map((p) => clean(p, 240)).filter(Boolean).slice(0, 12),
      tags: [...new Set((Array.isArray(s.tags) ? s.tags : []).filter((t) => TAGS.includes(t)))], ...(text ? { body: text, pictures } : {}), status: s.status === "draft" ? "draft" : "published" };
  }).filter((s) => s.title).sort((a, b) => b.date.localeCompare(a.date));
  const changelog = entries.filter((s) => s.status === "published").map(({ status, ...s }) => s), drafts = entries.filter((s) => s.status === "draft");
  const at = new Date().toISOString();
  await db.send(new UpdateCommand({ TableName: TABLE, Key: { email: "#content" }, UpdateExpression: "SET board = :b, drafts = :d, updatedAt = :t", ExpressionAttributeValues: { ":b": JSON.stringify({ roadmap, changelog }), ":d": JSON.stringify(drafts), ":t": at } }));
  return json(200, { ok: true, board: { roadmap, changelog: entries }, updatedAt: at });
}

// ---- Pictures ----
// Stored beside the site as flexmywork.com/media/<year>/<month>/<name>, with a name made from the words
// you give (good for search) and a long cache time. Site deploys leave this folder alone.
const TYPES = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };
export const PICTURE_TYPES = TYPES;
/** Keeps one picture in the library and gives back its address. `data` is the file itself. */
export async function storePicture({ name, type, data }) {
  const now = new Date().toISOString();
  const key = `media/${now.slice(0, 4)}/${now.slice(5, 7)}/${slug(String(name || "").replace(/\.[a-z0-9]+$/i, "")) || "picture"}-${randomUUID().slice(0, 6)}.${TYPES[type]}`;
  await s3.send(new PutObjectCommand({ Bucket: MEDIA_BUCKET, Key: key, Body: data, ContentType: type, CacheControl: "public,max-age=31536000,immutable" }));
  return `${SITE}/${key}`;
}
export async function mediaList() {
  const out = await s3.send(new ListObjectsV2Command({ Bucket: MEDIA_BUCKET, Prefix: "media/", MaxKeys: 500 }));
  const files = (out.Contents || []).filter((o) => !o.Key.endsWith("/")).sort((a, b) => new Date(b.LastModified) - new Date(a.LastModified)).map((o) => ({ url: `${SITE}/${o.Key}`, name: o.Key.split("/").pop(), bytes: o.Size, at: o.LastModified }));
  return json(200, { ok: true, files });
}
export async function mediaUpload(body) {
  const ext = TYPES[body.type];
  if (!ext) return bad("Only PNG, JPG, WebP and GIF pictures.");
  const data = Buffer.from(String(body.data || ""), "base64");
  if (data.length < 50 || data.length > 3 * 1024 * 1024) return bad("The picture must be under 3 MB.");
  return json(200, { ok: true, url: await storePicture({ name: body.name, type: body.type, data }) });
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
const flat = (t) => String(t ?? "").replace(/[\[\]()*_`#>!|\\]/g, " ").replace(/\s+/g, " ").trim();
export function replyMail(saved, { name, answer, date, message }) {
  const base = saved?.body || (saved?.greeting || saved?.signoff ? `${saved.greeting || "Hi {name},"}\n\n{answer}\n\n${saved.signoff || "Flexmywork"}` : REPLY_WORDS.body);
  const fill = (t) => t.replace(/\{name\}/g, flat(name) || "there").replace(/\{date\}/g, flat(date));
  const body = fill(base.includes("{answer}") ? base : base + "\n\n{answer}").replace(/\{answer\}/g, () => String(answer ?? "").trim());   // the answer is Markdown from the writer, and never left out
  const quoted = String(message ?? "").split("\n").map((l) => `> ${flat(l)}`).join("\n");
  const subject = clean(fill(saved?.subject || REPLY_WORDS.subject), 150);
  return renderEmail({ subject, preheader: flat(answer).slice(0, 140), heading: "", paragraphs: [], body: mdBody(`${body}\n\n---\n\nYou wrote on ${flat(date)}:\n\n${quoted}`),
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
  const mail = t.mail(editOf(t, body.values), samplesOf(t, body.samples));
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
