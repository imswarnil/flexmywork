// What every part of the admin API shares: the tables, plain answers, clean words, and one way to send an email.
// Nothing here logs an address, a name or a word anyone wrote.
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, DeleteCommand, GetCommand, ScanCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";
import { randomBytes } from "node:crypto";

export const TABLE = process.env.TABLE_NAME || "flexmywork-newsletter";
export const CONTACT_TABLE = process.env.CONTACT_TABLE || "flexmywork-contact";
export const SIGNALS_TABLE = process.env.SIGNALS_TABLE || "flexmywork-signals";
export const SUPPORT_TABLE = process.env.SUPPORT_TABLE || "flexmywork-support";
export const SITE = process.env.SITE_URL || "https://flexmywork.com";
export const FROM = process.env.FROM_EMAIL || "Flexmywork <admin@flexmywork.com>";
export const REPLY_TO = "admin@flexmywork.com";
export const DAY = 86400000;

export const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });
export const ses = new SESv2Client({});

export const json = (statusCode, obj) => ({ statusCode, headers: { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" }, body: JSON.stringify(obj) });
export const ok = (obj) => json(200, { ok: true, ...obj });
export const bad = (error) => json(400, { ok: false, error });
export const no = (error, extra = {}) => json(422, { ok: false, error, ...extra });   // understood, but not allowed now

export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const isDate = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
export const isTime = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v) && !Number.isNaN(Date.parse(v));
const MEDIA_RE = /^https:\/\/flexmywork\.com\/media\/[A-Za-z0-9][A-Za-z0-9/_.-]*$/;
/** The address when it is a picture from our own library, else "". */
export const ourPicture = (url) => (typeof url === "string" && MEDIA_RE.test(url) && !url.includes("..") ? url : "");
/** One line of plain words. */
export const line = (v, max) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
/** Several lines, as they were typed. */
export const words = (v, max) => String(v ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim().slice(0, max);
/** Someone else's words made plain, so they cannot become a link, a heading or a picture in what we send. */
export const flat = (t) => String(t ?? "").replace(/[\[\]()*_`#>!|\\]/g, " ").replace(/:::/g, " ").replace(/\s+/g, " ").trim();
/** Puts values in place of {fields}, once: a value that looks like a field stays as it is. A field we do not know stays too. */
export const fill = (text, values) => String(text ?? "").replace(/\{([a-z]+)\}/g, (all, k) => (Object.hasOwn(values, k) ? values[k] : all));
export const firstName = (name) => flat(name).split(" ")[0] || "";
export const day = (ms = Date.now()) => new Date(ms).toISOString().slice(0, 10);
export const newId = (n = 4) => randomBytes(n).toString("hex");
export const rangeOf = (q) => ([7, 14, 30, 90].includes(Number(q?.days)) ? Number(q.days) : 30);
export const gone = (err) => err?.name === "ConditionalCheckFailedException";
export const parse = (text, base) => { try { return JSON.parse(text) ?? base; } catch { return base; } };
/** A part that fails gives `base`, and the rest still loads. */
export const soft = async (name, fn, base = null) => { try { return await fn(); } catch (err) { console.error(`${name} error`, err?.name || "error"); return base; } };

const keyOf = (key, table) => (table === CONTACT_TABLE ? { id: key } : { email: key });
export const row = async (key, table = TABLE) => (await db.send(new GetCommand({ TableName: table, Key: keyOf(key, table) }))).Item;
export async function scanAll(input) {
  const items = [];
  let start;
  do { const page = await db.send(new ScanCommand({ ...input, ExclusiveStartKey: start })); items.push(...(page.Items || [])); start = page.LastEvaluatedKey; } while (start);
  return items;
}
/** Every row whose key starts with `prefix`, as { id, …row }. */
export const rowsOf = async (prefix) => (await scanAll({ TableName: TABLE, FilterExpression: "begins_with(email, :p)", ExpressionAttributeValues: { ":p": prefix } })).map(({ email, ...r }) => ({ id: email.slice(prefix.length), ...r }));
/** Changes one row: `set`, `add` and `take` by field name, `when` is a condition. Gives the whole row back. */
export async function save(key, set = {}, { remove = [], add = {}, take = {}, when, names = {}, values = {}, table = TABLE } = {}) {
  const n = { ...names }, v = { ...values };
  const sets = Object.entries(set).filter(([, x]) => x !== undefined).map(([k, x], i) => { n[`#s${i}`] = k; v[`:s${i}`] = x; return `#s${i} = :s${i}`; });
  const adds = Object.entries(add).map(([k, x], i) => { n[`#a${i}`] = k; v[`:a${i}`] = x; return `#a${i} :a${i}`; });
  const takes = Object.entries(take).map(([k, x], i) => { n[`#d${i}`] = k; v[`:d${i}`] = x; return `#d${i} :d${i}`; });
  const gones = remove.map((k, i) => { n[`#r${i}`] = k; return `#r${i}`; });
  const parts = [sets.length && `SET ${sets.join(", ")}`, adds.length && `ADD ${adds.join(", ")}`, takes.length && `DELETE ${takes.join(", ")}`, gones.length && `REMOVE ${gones.join(", ")}`].filter(Boolean);
  const out = await db.send(new UpdateCommand({ TableName: table, Key: keyOf(key, table), UpdateExpression: parts.join(" "), ReturnValues: "ALL_NEW", ...(when ? { ConditionExpression: when } : {}),
    ...(Object.keys(n).length ? { ExpressionAttributeNames: n } : {}), ...(Object.keys(v).length ? { ExpressionAttributeValues: v } : {}) }));
  return out.Attributes || {};
}
/** `save` options for "only if this person has a row". */
export const known = { when: "attribute_exists(#known)", names: { "#known": "status" } };
export const drop = (key) => db.send(new DeleteCommand({ TableName: TABLE, Key: { email: key } }));
/** Runs `fn` over a list, a few at a time. */
export async function each(list, width, fn) { const out = new Array(list.length); let i = 0; await Promise.all(Array.from({ length: Math.min(width, list.length) }, async () => { while (i < list.length) { const at = i++; out[at] = await fn(list[at], at); } })); return out; }

export const emailStopped = async () => (await row("#settings"))?.emailsOff === true;
/** Sends one email from admin@flexmywork.com. Answers come to that mailbox. */
export const deliver = (to, mail, unsubscribeUrl = "", from = FROM) => ses.send(new SendEmailCommand({
  FromEmailAddress: from, Destination: { ToAddresses: [to] }, ReplyToAddresses: [REPLY_TO],
  Content: { Simple: {
    Subject: { Data: mail.subject, Charset: "UTF-8" }, Body: { Html: { Data: mail.html, Charset: "UTF-8" }, Text: { Data: mail.text, Charset: "UTF-8" } },
    ...(unsubscribeUrl ? { Headers: [{ Name: "List-Unsubscribe", Value: /^https:/.test(unsubscribeUrl) ? `<${unsubscribeUrl}>, <mailto:${REPLY_TO}?subject=unsubscribe>` : `<${unsubscribeUrl}>` }] } : {}),
  } },
}));
/** Where a person leaves. Someone who never joined the list has no link of their own, so they write to us. */
export const leaveLink = (p) => (p?.token ? `${SITE}/unsubscribe?e=${encodeURIComponent(p.email)}&t=${encodeURIComponent(p.token)}` : `mailto:${REPLY_TO}?subject=unsubscribe`);
const KEEP_MAILS = 40, SHORT = 600;
/** Notes on a person's row that we wrote to them: time and subject, and the words only when they are short. */
export async function noteMail(email, { subject, kind, text = "", template = "" }) {
  const at = new Date().toISOString(), entry = { at, subject: line(subject, 150), kind, ...(template ? { template } : {}), ...(text && text.length <= SHORT ? { text } : {}) };
  try {
    const out = await db.send(new UpdateCommand({ TableName: TABLE, Key: { email }, ConditionExpression: "attribute_exists(#s)", ReturnValues: "ALL_NEW",
      UpdateExpression: "SET mails = list_append(if_not_exists(mails, :none), :m), lastSentAt = :t, lastEmail = :e ADD sentCount :one",
      ExpressionAttributeNames: { "#s": "status" }, ExpressionAttributeValues: { ":none": [], ":m": [entry], ":t": at, ":e": entry.subject.slice(0, 60), ":one": 1 } }));
    const mails = out.Attributes?.mails || [];
    if (mails.length > KEEP_MAILS + 20) await save(email, { mails: mails.slice(-KEEP_MAILS) }, known);
  } catch (err) { if (!gone(err)) console.error("mail note error", err?.name || "error"); }   // the email is out either way
  return at;
}
