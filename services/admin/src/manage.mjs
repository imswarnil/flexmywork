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
import { mdEmail, mdText } from "../../api/src/emails/md.mjs";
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
  body: { html: mdEmail(c.body), text: mdText(c.body) },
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
// The answer goes out from admin@flexmywork.com and is kept with the message. What the person writes
// back arrives in that mailbox, not here.
export async function messageReply(body) {
  const text = String(body.text ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim().slice(0, 5000);
  if (typeof body.id !== "string" || body.id.length > 80 || body.id.startsWith("#")) return bad("Unknown message.");
  if (text.length < 2) return bad("Write your answer first.");
  const m = (await db.send(new GetCommand({ TableName: CONTACT_TABLE, Key: { id: body.id } }))).Item;
  if (!m?.createdAt || !EMAIL_RE.test(m.email || "")) return bad("Unknown message.");
  const quoted = String(m.message || "").split("\n").map((l) => `> ${l}`).join("\n");
  const words = (await row("#email#reply")) || {};
  await ses.send(new SendEmailCommand({
    FromEmailAddress: FROM, Destination: { ToAddresses: [m.email] }, ReplyToAddresses: [REPLY_TO],
    Content: { Simple: { Subject: { Data: words.subject || REPLY_WORDS.subject, Charset: "UTF-8" }, Body: { Text: { Data: replyText(words, { name: m.name, text, date: String(m.createdAt).slice(0, 10), quoted }), Charset: "UTF-8" } } } },
  }));
  const at = new Date().toISOString();
  await db.send(new UpdateCommand({
    TableName: CONTACT_TABLE, Key: { id: body.id }, UpdateExpression: "SET #s = :s, updatedAt = :t, replies = list_append(if_not_exists(replies, :none), :r)",
    ExpressionAttributeNames: { "#s": "status" }, ExpressionAttributeValues: { ":s": "answered", ":t": at, ":none": [], ":r": [{ at, text }] },
  }));
  return json(200, { ok: true });
}

// ---- The roadmap and changelog ----
// Kept as one row, `#content`; the public API hands it to the site. Empty means: show what the site was built with.
const STATES = ["later", "planned", "building"];
const slug = (s) => clean(s, 60).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
export const boardRows = async () => { const c = await row("#content"); return c?.board ? JSON.parse(c.board) : null; };
export async function contentRead() {
  const c = await row("#content");
  const votes = (await row("#votes")) || {};
  return json(200, { ok: true, board: c?.board ? JSON.parse(c.board) : null, updatedAt: c?.updatedAt || null, votes: Object.fromEntries(Object.entries(votes).filter(([k, v]) => k !== "email" && typeof v === "number")) });
}
export async function contentWrite(body) {
  if (!Array.isArray(body.roadmap) || !Array.isArray(body.changelog) || body.roadmap.length > 40 || body.changelog.length > 100) return bad("That could not be saved.");
  const ids = new Set();
  const unique = (base) => { let id = base || "card", n = 2; while (ids.has(id)) id = `${base}-${n++}`; ids.add(id); return id; };
  const roadmap = body.roadmap.map((c) => ({ id: unique(/^[a-z0-9-]{2,40}$/.test(c.id || "") ? c.id : slug(c.title)), title: clean(c.title, 80), note: clean(c.note, 240), kind: ["plan", "idea", "fix"].includes(c.kind) ? c.kind : "plan", state: STATES.includes(c.state) ? c.state : "planned", release: clean(c.release, 40) })).filter((c) => c.title);
  ids.clear();
  const changelog = body.changelog.map((s) => ({ id: unique(/^[a-z0-9-]{2,40}$/.test(s.id || "") ? s.id : slug(s.title)), date: /^\d{4}-\d{2}-\d{2}$/.test(s.date || "") ? s.date : new Date().toISOString().slice(0, 10), title: clean(s.title, 100), points: (Array.isArray(s.points) ? s.points : []).map((p) => clean(p, 240)).filter(Boolean).slice(0, 12) })).filter((s) => s.title)
    .sort((a, b) => b.date.localeCompare(a.date));
  const at = new Date().toISOString();
  await db.send(new UpdateCommand({ TableName: TABLE, Key: { email: "#content" }, UpdateExpression: "SET board = :b, updatedAt = :t", ExpressionAttributeValues: { ":b": JSON.stringify({ roadmap, changelog }), ":t": at } }));
  return json(200, { ok: true, board: { roadmap, changelog }, updatedAt: at });
}

// ---- Pictures ----
// Stored beside the site as flexmywork.com/media/<year>/<month>/<name>, with a name made from the words
// you give (good for search) and a long cache time. Site deploys leave this folder alone.
const TYPES = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };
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
  const now = new Date().toISOString();
  const key = `media/${now.slice(0, 4)}/${now.slice(5, 7)}/${slug(String(body.name || "").replace(/\.[a-z0-9]+$/i, "")) || "picture"}-${randomUUID().slice(0, 6)}.${ext}`;
  await s3.send(new PutObjectCommand({ Bucket: MEDIA_BUCKET, Key: key, Body: data, ContentType: body.type, CacheControl: "public,max-age=31536000,immutable" }));
  return json(200, { ok: true, url: `${SITE}/${key}` });
}

// ---- The words of the emails we send ----
// Layout and pictures stay as designed; the words can be changed. Each email keeps its changes in one
// row, `#email#<id>`, which is read where that email is sent. An empty field keeps the original words.
const paras = (v) => String(v ?? "").split(/\n\s*\n/).map((x) => clean(x.replace(/\s+/g, " "), 900)).filter(Boolean).slice(0, 8);
const REPLY_WORDS = { subject: "Re: your message to Flexmywork", greeting: "Hi {name},", signoff: "Flexmywork" };
const replyText = (w, { name, text, date, quoted }) => `${(w.greeting || REPLY_WORDS.greeting).replace("{name}", name || "there")}\n\n${text}\n\n${w.signoff || REPLY_WORDS.signoff}\n${SITE}\n\nYou wrote on ${date}:\n${quoted}`;
const pre = (text) => `<body style="margin:0;padding:28px;background:#f5f3ee;font:15px/1.6 ui-monospace,Menlo,monospace;color:#14161a;white-space:pre-wrap">${text.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]))}</body>`;
const line = (key, label, max) => ({ key, label, kind: "line", max }), block = (key, label) => ({ key, label, kind: "paragraphs", max: 4000 });
const TEMPLATES = [
  { id: "welcome", name: "Welcome", when: "Sent once, by itself, when someone joins the list.",
    fields: [line("subject", "Subject", 150), line("preheader", "Preview line, shown beside the subject in the inbox", 200), line("heading", "Big line at the top", 120), block("paragraphs", "Opening paragraphs"), block("noteParagraphs", "The note from the founder")],
    base: () => { const b = welcomeParts({ siteUrl: SITE }); return { subject: b.subject, preheader: b.preheader, heading: b.heading, paragraphs: b.paragraphs, noteParagraphs: b.note.paragraphs }; },
    html: (edit) => renderWelcomeEmail({ siteUrl: SITE, unsubscribeUrl: `${SITE}/unsubscribe`, edit }).html },
  { id: "update", name: "Product update", when: "The ready-made update, sent by hand with scripts/newsletter.mjs. Newsletters written in the console do not use it.",
    fields: [line("subject", "Subject", 150), line("preheader", "Preview line, shown beside the subject in the inbox", 200), line("heading", "Big line at the top", 120), block("paragraphs", "Paragraphs"), line("buttonLabel", "Words on the button", 40)],
    base: () => { const b = updateParts({ siteUrl: SITE }); return { subject: b.subject, preheader: b.preheader, heading: b.heading, paragraphs: b.paragraphs, buttonLabel: b.button.label }; },
    html: (edit) => renderUpdateEmail({ siteUrl: SITE, unsubscribeUrl: `${SITE}/unsubscribe`, edit }).html },
  { id: "reply", name: "Reply to a message", when: "Sent when you answer a contact message from the console. Plain text. {name} becomes the person's name.",
    fields: [line("subject", "Subject", 150), line("greeting", "Greeting", 80), line("signoff", "Sign-off", 80)],
    base: () => ({ ...REPLY_WORDS }),
    html: (edit) => pre(`Subject: ${edit?.subject || REPLY_WORDS.subject}\n\n` + replyText(edit || {}, { name: "Sam", text: "Your answer goes here.", date: "2027-01-02", quoted: "> Their message, quoted." })) },
];
const template = (id) => TEMPLATES.find((t) => t.id === id);
const editOf = (t, values) => Object.fromEntries(t.fields.map((f) => [f.key, f.kind === "paragraphs" ? paras(values?.[f.key]) : clean(values?.[f.key], f.max)]));
const isSet = (v) => (Array.isArray(v) ? v.length > 0 : !!v);
export async function templateRead() {
  const templates = await Promise.all(TEMPLATES.map(async (t) => {
    const saved = (await row(`#email#${t.id}`)) || {}, base = t.base();
    return { id: t.id, name: t.name, when: t.when, changed: !!saved.updatedAt, updatedAt: saved.updatedAt || null, html: t.html(saved),
      fields: t.fields.map((f) => { const v = isSet(saved[f.key]) ? saved[f.key] : base[f.key]; return { ...f, value: Array.isArray(v) ? v.join("\n\n") : v }; }) };
  }));
  return json(200, { ok: true, templates });
}
export async function templatePreview(body) {
  const t = template(body.id);
  return t ? json(200, { ok: true, html: t.html(editOf(t, body.values)) }) : bad("Unknown email.");
}
export async function templateWrite(body) {
  const t = template(body.id);
  if (!t) return bad("Unknown email.");
  const e = editOf(t, body.reset === true ? {} : body.values), names = {}, values = { ":t": body.reset === true ? "" : new Date().toISOString() };
  t.fields.forEach((f, i) => { names[`#f${i}`] = f.key; values[`:v${i}`] = e[f.key]; });
  await db.send(new UpdateCommand({ TableName: TABLE, Key: { email: `#email#${t.id}` }, UpdateExpression: `SET updatedAt = :t, ${t.fields.map((_, i) => `#f${i} = :v${i}`).join(", ")}`, ExpressionAttributeNames: names, ExpressionAttributeValues: values }));
  return templateRead();
}
