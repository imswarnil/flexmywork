// Flexmywork newsletter API. One Lambda behind a Function URL, reached only through CloudFront (/api/*).
//
//   POST /subscribe    { email, source? }                  join the list (sends the welcome email once)
//   POST /unsubscribe  { email, token }                    leave the list (token comes from the email link)
//   POST /preferences  { email, token, topics? }           read, or with topics save, which emails a person gets
//   GET  /wall                                             the latest notes
//   POST /wall         { email, message, gif? }            pin a note (one per person, a new one replaces it)
//   GET  /scores                                           the three best typing scores
//   POST /scores       { email, name?, score, wpm }        keep a score if it beats the person's best
//   POST /contact      { name, email, topic, message, newsletter? }   a message from the contact page
//   GET  /board                                            the roadmap and changelog as edited in the admin console
//   GET  /posts                                            the published blog posts written in the console, for the site's build
//   POST /gifs         { q }                               search GIPHY for the guestbook (needs GIPHY_KEY in the settings)
//   GET  /votes                                            how many votes each roadmap card has
//   POST /vote         { item?, on?, token? }              vote for a card, or take the vote back
//   POST /hit          { first?, from?, page? }            a page is open: a visit when `first`, then once a minute
//   POST /signal       { events, consent?, vid?, visit?, first?, from? }   up to 20 things that happened (signals.mjs)
//   POST /forget-visitor { vid }                           delete everything kept about one browser
//
// subscribe, contact and wall (POST) also take `vid`, the id a browser has after the visitor pressed Allow:
// that browser is then linked to the person (people.mjs, services/DATA.md).
//
// subscribe, contact, wall (POST) and scores (POST) also take `captcha`: the token from the Turnstile
// widget on the page. It is checked in captcha.mjs when TURNSTILE_SECRET is in the settings, and skipped when not.
//
// Storage: ONE DynamoDB table, the newsletter list. One row per email address:
//   status     active | unsubscribed | none (known to us from a message or the app, never on the list)
//   topics     the kinds of email the person chose to get (a set; see topics.mjs)
//   segments   labels we put on the person, to send to one group only (a set; see topics.mjs)
//   token      the secret in their email links; source, consentAt, createdAt, updatedAt, welcomeSentAt
//   lastSentAt, lastEmail, sentCount   what we last sent them, and how many emails so far
//   the fields other parts write about the person (account, case counts, browsers): services/DATA.md
// The row also carries that person's wall note and best score. Rows whose key starts with "#" are
// counters, not people, and delete themselves (expiresAt). Email addresses never leave this function.
//
// Contact messages live in a second table (flexmywork-contact), one row per message: each is a case with
// a number. A message makes a row here for the person with `status: none`, which gets no newsletter, and
// never adds anyone to the list unless they ticked the box. Counts of visits, pages and actions, and the
// journeys of visitors who allowed them, are in a third (flexmywork-signals).
//
// Status codes: CloudFront replaces any 403 or 404 with the site's "not found" page, so this API
// never answers with those. "Not allowed" is 422 and an unknown route is 400.
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";
import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { renderWelcomeEmail } from "./emails/welcome.mjs";
import { cleanGif } from "./gif.mjs";
import { searchGiphy } from "./giphy.mjs";
import { TOPICS, ALL_TOPICS, cleanTopics } from "./topics.mjs";
import { VOTE_IDS, VOTES_ANYONE, VOTES_SIGNED_IN } from "./board.mjs";
import { checkToken, APP_CLIENT, ADMIN_CLIENT } from "./token.mjs";
import { verifyCaptcha } from "./captcha.mjs";
import { countVisit, dropVisitor, forgetVisitor, isBot, sourceName, takeBatch, tooLoud, validVid, whereOf } from "./signals.mjs";
import { hasAccount, noteCase, remember } from "./people.mjs";
export { sourceName };

const TABLE = process.env.TABLE_NAME || "flexmywork-newsletter";
const FROM_EMAIL = process.env.FROM_EMAIL || "Flexmywork <admin@flexmywork.com>";
const SITE_URL = process.env.SITE_URL || "https://flexmywork.com";
const SEND_WELCOME = process.env.SEND_WELCOME !== "false";
const WALL_OPEN = process.env.WALL_OPEN !== "false"; // set to "false" to stop new notes without a deploy
// Anyone can type any address into the form. This ceiling stops the form being used to flood
// strangers with our welcome email. Past it, people still join; they get the welcome email later
// (scripts/newsletter.mjs send welcome --missing).
const WELCOME_DAILY_CAP = Number(process.env.WELCOME_DAILY_CAP || 300);
const CONTACT_TABLE = process.env.CONTACT_TABLE || "flexmywork-contact";
const CONTACT_TO = process.env.CONTACT_TO || "admin@flexmywork.com";
// A ceiling on messages a day, so the form cannot fill the table or the inbox.
const CONTACT_DAILY_CAP = Number(process.env.CONTACT_DAILY_CAP || 200);
const CONTACT_TOPICS = { question: "A question", bug: "Something is broken", idea: "An idea or request", privacy: "My data or privacy", press: "Press or partnership", other: "Something else" };
const MAX_NOTES = 30;
const MAX_BODY = 8192;   // a contact message is 2,000 characters and a captcha token up to 2,048
const CAPTCHA_ROUTES = ["subscribe", "contact", "wall", "scores"];   // the forms; not votes or page counts

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });
const ses = new SESv2Client({});

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const LINK_RE = /(https?:\/\/|www\.)/i;
const json = (statusCode, obj) => ({
  statusCode,
  headers: { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" },
  body: JSON.stringify(obj),
});
// collapse whitespace and drop control characters; the page renders notes as plain text
const clean = (v, max) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const validEmail = (e) => EMAIL_RE.test(e) && e.length <= 254;
const sameToken = (a, b) => {
  const x = Buffer.from(String(a ?? "")), y = Buffer.from(String(b ?? ""));
  return x.length > 0 && x.length === y.length && timingSafeEqual(x, y);
};

function readBody(event) {
  const raw = event.isBase64Encoded ? Buffer.from(event.body || "", "base64").toString("utf8") : (event.body || "{}");
  if (raw.length > MAX_BODY) throw new Error("too large");
  const body = JSON.parse(raw || "{}");
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("not an object");
  return body;
}

// The switches in the admin console: one row, `#settings`. A missing row or field means "on".
// Kept for a minute while the function is warm, so a busy day does not read it on every signup.
const SETTINGS_TTL = Number(process.env.SETTINGS_TTL_MS ?? 60000);
let switches = null, switchesAt = 0;
async function emailOn(kind) {
  if (!switches || Date.now() - switchesAt >= SETTINGS_TTL) {
    try { switches = (await db.send(new GetCommand({ TableName: TABLE, Key: { email: "#settings" } }))).Item || {}; switchesAt = Date.now(); }
    catch (err) { console.error("settings error", err?.name || "error"); switches = switches || {}; }
  }
  return switches.emailsOff !== true && switches[`${kind}Off`] !== true;
}

// Counts today's welcome emails in a row that deletes itself after two days. False once the cap is reached.
async function underWelcomeCap() {
  try {
    await db.send(new UpdateCommand({
      TableName: TABLE, Key: { email: `#welcome#${new Date().toISOString().slice(0, 10)}` },
      UpdateExpression: "ADD n :one SET expiresAt = :x",
      ConditionExpression: "attribute_not_exists(n) OR n < :max",
      ExpressionAttributeValues: { ":one": 1, ":max": WELCOME_DAILY_CAP, ":x": Math.floor(Date.now() / 1000) + 2 * 86400 },
    }));
    return true;
  } catch (err) {
    if (err?.name !== "ConditionalCheckFailedException") console.error("welcome cap error", err?.name || "error");
    return false;
  }
}

// Never let a mail failure fail the signup.
async function sendWelcome(email, token) {
  if (!SEND_WELCOME || !(await emailOn("welcome")) || !(await underWelcomeCap())) return;
  try {
    const unsubscribeUrl = `${SITE_URL}/unsubscribe?e=${encodeURIComponent(email)}&t=${encodeURIComponent(token)}`;
    // the words of the welcome email may have been changed in the admin console (one row, `#email#welcome`)
    const edit = await db.send(new GetCommand({ TableName: TABLE, Key: { email: "#email#welcome" } })).then((r) => r.Item, () => undefined);
    const { subject, html, text } = renderWelcomeEmail({ siteUrl: SITE_URL, unsubscribeUrl, edit });
    await ses.send(new SendEmailCommand({
      FromEmailAddress: FROM_EMAIL,
      Destination: { ToAddresses: [email] },
      Content: { Simple: {
        Subject: { Data: subject, Charset: "UTF-8" },
        Body: { Html: { Data: html, Charset: "UTF-8" }, Text: { Data: text, Charset: "UTF-8" } },
        Headers: [{ Name: "List-Unsubscribe", Value: `<${unsubscribeUrl}>, <mailto:admin@flexmywork.com?subject=unsubscribe>` }],
      } },
    }));
    await db.send(new UpdateCommand({ TableName: TABLE, Key: { email }, UpdateExpression: "SET welcomeSentAt = :t, lastSentAt = :t, lastEmail = :e ADD sentCount :one", ExpressionAttributeValues: { ":t": new Date().toISOString(), ":e": "welcome", ":one": 1 } }));
  } catch (err) {
    console.error("welcome email error", err?.name || "error"); // never log the address
  }
}

async function subscribe(body, where) {
  const res = await join(body);
  if (res.statusCode === 200 && !body.website) await remember(db, TABLE, String(body.email).trim().toLowerCase(), body, where);
  return res;
}
async function join(body) {
  const email = String(body.email || "").trim().toLowerCase();
  if (!validEmail(email)) return json(400, { ok: false, error: "Please enter a valid email." });
  if (body.website) return json(200, { ok: true, already: false }); // a field people never see; only bots fill it
  const now = new Date().toISOString();
  const token = randomUUID();
  try {
    await db.send(new PutCommand({
      TableName: TABLE,
      Item: {
        email, status: "active", source: clean(body.source || "landing", 40), token,
        topics: new Set(ALL_TOPICS), segments: new Set(["waitlist"]), consentAt: now, createdAt: now, updatedAt: now,
      },
      ConditionExpression: "attribute_not_exists(email)",
    }));
    await bump("signups");
    await sendWelcome(email, token);
    return json(200, { ok: true, already: false });
  } catch (err) {
    if (err?.name !== "ConditionalCheckFailedException") {
      console.error("subscribe error", err?.name || "error");
      return json(500, { ok: false, error: "Something went wrong. Please try again." });
    }
    // Known to us but never on the list (a message, or the app): the row becomes a full list row and keeps
    // everything else. Only one of two sign-ups at the same moment gets through, so one welcome email goes out.
    try {
      await db.send(new UpdateCommand({
        TableName: TABLE, Key: { email },
        UpdateExpression: "SET #s = :a, #t = :tok, topics = :all, consentAt = :t, updatedAt = :t ADD #g :seg",
        ConditionExpression: "#s = :none",
        ExpressionAttributeNames: { "#s": "status", "#t": "token", "#g": "segments" },
        ExpressionAttributeValues: { ":a": "active", ":none": "none", ":tok": token, ":all": new Set(ALL_TOPICS), ":t": now, ":seg": new Set(["waitlist"]) },
      }));
      await bump("signups");
      await sendWelcome(email, token);
      return json(200, { ok: true, already: false });
    } catch (e) {
      if (e?.name !== "ConditionalCheckFailedException") {
        console.error("subscribe error", e?.name || "error");
        return json(500, { ok: false, error: "Something went wrong. Please try again." });
      }
    }
    // Already on the list: make sure they are active again. No second welcome email.
    try {
      await db.send(new UpdateCommand({
        TableName: TABLE, Key: { email },
        UpdateExpression: "SET #s = :a, updatedAt = :t, consentAt = :t, #t = if_not_exists(#t, :tok), topics = if_not_exists(topics, :all) REMOVE unsubscribedAt",
        ConditionExpression: "attribute_exists(email)",
        ExpressionAttributeNames: { "#s": "status", "#t": "token" }, ExpressionAttributeValues: { ":a": "active", ":t": now, ":tok": token, ":all": new Set(ALL_TOPICS) },
      }));
    } catch (e) { console.error("reactivate error", e?.name || "error"); }
    return json(200, { ok: true, already: true });
  }
}

async function unsubscribe(body) {
  const email = String(body.email || "").trim().toLowerCase();
  const fail = () => json(400, { ok: false, error: "This unsubscribe link is not valid." });
  if (!validEmail(email) || !body.token) return fail();
  try {
    const row = await db.send(new GetCommand({ TableName: TABLE, Key: { email }, ProjectionExpression: "#t, #s", ExpressionAttributeNames: { "#t": "token", "#s": "status" } }));
    if (!row.Item || row.Item.status === "none" || !sameToken(row.Item.token, body.token)) return fail();
    // Leaving the list also takes the note off the wall and the score off the board.
    await db.send(new UpdateCommand({
      TableName: TABLE, Key: { email },
      UpdateExpression: "SET #s = :u, updatedAt = :t, unsubscribedAt = :t REMOVE wall, game",
      ExpressionAttributeNames: { "#s": "status" }, ExpressionAttributeValues: { ":u": "unsubscribed", ":t": new Date().toISOString() },
    }));
    return json(200, { ok: true });
  } catch (err) {
    console.error("unsubscribe error", err?.name || "error");
    return json(500, { ok: false, error: "Could not unsubscribe." });
  }
}

// The page behind every email's link. Without `topics` it answers what the person gets now;
// with `topics` it saves the choice. Choosing nothing is the same as unsubscribing.
async function preferences(body) {
  const email = String(body.email || "").trim().toLowerCase();
  const fail = () => json(400, { ok: false, error: "This link is not valid." });
  if (!validEmail(email) || !body.token) return fail();
  try {
    const row = await db.send(new GetCommand({ TableName: TABLE, Key: { email }, ProjectionExpression: "#t, #s, topics", ExpressionAttributeNames: { "#t": "token", "#s": "status" } }));
    if (!row.Item || row.Item.status === "none" || !sameToken(row.Item.token, body.token)) return fail();   // `none` only becomes `active` by joining
    const choices = ALL_TOPICS.map((id) => ({ id, ...TOPICS[id] }));
    if (body.topics === undefined) {
      const active = row.Item.status === "active";
      return json(200, { ok: true, subscribed: active, topics: active ? cleanTopics([...(row.Item.topics || ALL_TOPICS)]) : [], choices });
    }
    const topics = cleanTopics(body.topics);
    if (topics.length === 0) return unsubscribe(body);
    const now = new Date().toISOString();
    await db.send(new UpdateCommand({
      TableName: TABLE, Key: { email },
      UpdateExpression: "SET #s = :a, topics = :tp, updatedAt = :t REMOVE unsubscribedAt",
      ExpressionAttributeNames: { "#s": "status" }, ExpressionAttributeValues: { ":a": "active", ":tp": new Set(topics), ":t": now },
    }));
    return json(200, { ok: true, subscribed: true, topics, choices });
  } catch (err) {
    console.error("preferences error", err?.name || "error");
    return json(500, { ok: false, error: "Could not save your choice." });
  }
}

async function wallRead() {
  try {
    const out = await db.send(new QueryCommand({
      TableName: TABLE, IndexName: "wall-index",
      KeyConditionExpression: "wall = :w", ExpressionAttributeValues: { ":w": "1" },
      ScanIndexForward: false, Limit: MAX_NOTES,
    }));
    const notes = (out.Items || []).map((n) => ({ message: n.message, gif: n.gif || undefined, createdAt: n.noteAt }));
    return json(200, { ok: true, notes });
  } catch (err) {
    console.error("wall read error", err?.name || "error");
    return json(500, { ok: false, error: "Could not load the guestbook." });
  }
}

async function wallWrite(body, where) {
  if (!WALL_OPEN) return json(422, { ok: false, error: "The guestbook is closed for now." });
  const email = String(body.email || "").trim().toLowerCase();
  const message = clean(body.message, 280);
  const gif = cleanGif(body.gif);
  if (message.length < 2) return json(400, { ok: false, error: "Write a few words first." });
  if (LINK_RE.test(message)) return json(400, { ok: false, error: "Links are not allowed in the guestbook." });
  if (gif === null) return json(400, { ok: false, error: "Only GIF links from GIPHY or Tenor can be added." });
  if (!validEmail(email)) return json(422, { ok: false, error: "Sign up with your email first, then post." });
  try {
    // Only someone on the list can pin a note. The page signs them up through /subscribe first.
    await db.send(new UpdateCommand({
      TableName: TABLE, Key: { email },
      UpdateExpression: (gif ? "SET message = :m, gif = :g, noteAt = :t, wall = :w" : "SET message = :m, noteAt = :t, wall = :w REMOVE gif") + " ADD #g :seg",
      ConditionExpression: "#s = :active",
      ExpressionAttributeNames: { "#s": "status", "#g": "segments" },   // "segments" is a reserved word in DynamoDB
      ExpressionAttributeValues: { ":m": message, ":t": new Date().toISOString(), ":w": "1", ":active": "active", ":seg": new Set(["wall"]), ...(gif ? { ":g": gif } : {}) },
    }));
    await remember(db, TABLE, email, body, where);
    return json(200, { ok: true });
  } catch (err) {
    if (err?.name === "ConditionalCheckFailedException") return json(422, { ok: false, error: "Sign up with your email first, then post." });
    console.error("wall write error", err?.name || "error");
    return json(500, { ok: false, error: "Could not post your note." });
  }
}

async function scoresRead() {
  try {
    const out = await db.send(new QueryCommand({
      TableName: TABLE, IndexName: "score-index",
      KeyConditionExpression: "game = :g", ExpressionAttributeValues: { ":g": "1" },
      ScanIndexForward: false, Limit: 3,
    }));
    return json(200, { ok: true, top: (out.Items || []).map((r) => ({ name: r.player || "Anonymous", score: r.score, wpm: r.wpm })) });
  } catch (err) {
    console.error("scores read error", err?.name || "error");
    return json(500, { ok: false, error: "Could not load scores." });
  }
}

// Scores come from the browser, so they can be faked: check a winner before giving a prize.
async function scoresWrite(body) {
  const email = String(body.email || "").trim().toLowerCase();
  const player = clean(body.name, 24);
  const score = Math.floor(Number(body.score));
  const wpm = Math.floor(Number(body.wpm));
  if (!(score > 0 && score <= 200000) || !(wpm >= 0 && wpm <= 250) || LINK_RE.test(player)) return json(400, { ok: false, error: "That score could not be saved." });
  if (!validEmail(email)) return json(422, { ok: false, error: "Sign up with your email first." });
  try {
    await db.send(new UpdateCommand({
      TableName: TABLE, Key: { email },
      UpdateExpression: "SET score = :s, wpm = :w, player = :n, game = :g, scoreAt = :t ADD #g :seg",
      ConditionExpression: "#s = :active AND (attribute_not_exists(score) OR score < :s)",
      ExpressionAttributeNames: { "#s": "status", "#g": "segments" },
      ExpressionAttributeValues: { ":s": score, ":w": wpm, ":n": player || "Anonymous", ":g": "1", ":t": new Date().toISOString(), ":active": "active", ":seg": new Set(["player"]) },
    }));
    return json(200, { ok: true, best: true });
  } catch (err) {
    if (err?.name === "ConditionalCheckFailedException") return json(200, { ok: true, best: false });
    console.error("scores write error", err?.name || "error");
    return json(500, { ok: false, error: "Could not save your score." });
  }
}

// The next case number, from one counting row. A message without a number is better than no message.
async function caseNumber() {
  try {
    return (await db.send(new UpdateCommand({ TableName: CONTACT_TABLE, Key: { id: "#counter" }, UpdateExpression: "ADD #n :one", ExpressionAttributeNames: { "#n": "n" }, ExpressionAttributeValues: { ":one": 1 }, ReturnValues: "UPDATED_NEW" }))).Attributes?.n;
  } catch (err) { console.error("case number error", err?.name || "error"); return undefined; }
}
// A message from the contact page opens a case (services/DATA.md, section 3). It is stored, the owner is
// told by email, the sender gets a row in the master table, and joins the list only if they ticked the box.
// The answer is the same for everyone: it never says whether an address is known to us.
async function contact(body, where) {
  if (body.website) return json(200, { ok: true }); // the hidden field; only bots fill it
  const email = String(body.email || "").trim().toLowerCase();
  const name = clean(body.name, 80);
  const topic = Object.hasOwn(CONTACT_TOPICS, body.topic) ? body.topic : "other";
  const message = String(body.message ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim().slice(0, 2000);
  if (name.length < 2) return json(400, { ok: false, error: "Please tell us your name." });
  if (!validEmail(email)) return json(400, { ok: false, error: "Please enter a valid email." });
  if (message.length < 10) return json(400, { ok: false, error: "Please write a little more, so we can help." });
  const now = new Date().toISOString();
  const wantsNews = body.newsletter === true;
  try {
    await db.send(new UpdateCommand({
      TableName: CONTACT_TABLE, Key: { id: `#day#${now.slice(0, 10)}` },
      UpdateExpression: "ADD n :one SET expiresAt = :x",
      ConditionExpression: "attribute_not_exists(n) OR n < :max",
      ExpressionAttributeValues: { ":one": 1, ":max": CONTACT_DAILY_CAP, ":x": Math.floor(Date.now() / 1000) + 2 * 86400 },
    }));
  } catch (err) {
    if (err?.name === "ConditionalCheckFailedException") return json(429, { ok: false, error: "We have had a lot of messages today. Please email us instead." });
    console.error("contact cap error", err?.name || "error");
    return json(500, { ok: false, error: "Could not send your message. Please email us instead." });
  }
  const id = `${now}#${randomUUID().slice(0, 8)}`;
  const [number, account] = await Promise.all([caseNumber(), hasAccount(db, TABLE, email)]);
  try {
    await db.send(new PutCommand({
      TableName: CONTACT_TABLE,
      Item: { id, createdAt: now, status: "new", name, email, topic, message, newsletter: wantsNews, source: clean(body.source || "contact", 40),
        number, category: topic, priority: account ? "high" : "normal", accountAtOpen: account },
    }));
  } catch (err) {
    console.error("contact error", err?.name || "error");
    return json(500, { ok: false, error: "Could not send your message. Please email us instead." });
  }
  await noteCase(db, TABLE, { email, name, now });
  if (await emailOn("contactNotice")) try {
    await ses.send(new SendEmailCommand({
      FromEmailAddress: FROM_EMAIL, Destination: { ToAddresses: [CONTACT_TO] }, ReplyToAddresses: [email],
      Content: { Simple: {
        Subject: { Data: `${number ? `Case #${number}` : "Contact form"}: ${CONTACT_TOPICS[topic]}`, Charset: "UTF-8" },
        Body: { Text: { Data: `From: ${name} <${email}>\nAbout: ${CONTACT_TOPICS[topic]}\nWants the newsletter: ${wantsNews ? "yes" : "no"}\n\n${message}\n\nReply to this email to answer.`, Charset: "UTF-8" } },
      } },
    }));
  } catch (err) { console.error("contact notify error", err?.name || "error"); } // the message is saved either way
  if (wantsNews) await join({ email, source: "contact" });
  await remember(db, TABLE, email, body, where);
  return json(200, { ok: true });
}

// The two public lists are the same for everyone, so the CDN may keep them for half a minute.
// ---- Numbers shown on the site: visits, sign-ups and who is here now ----
// Counters only, about nobody. The visitor's address and browser are read and never stored.
// `#stats` holds the running totals; `#live#<minute>` rows count visits in one minute and delete themselves.
const minuteKey = (ms) => `#live#${new Date(ms).toISOString().slice(0, 16)}`;
async function bump(field) {
  try {
    await db.send(new UpdateCommand({
      TableName: TABLE, Key: { email: "#stats" },
      UpdateExpression: "ADD #f :inc", ExpressionAttributeNames: { "#f": field }, ExpressionAttributeValues: { ":inc": 1 },
    }));
    // the same count per day, for the trend in the admin console
    await db.send(new UpdateCommand({
      TableName: TABLE, Key: { email: `#day#${new Date().toISOString().slice(0, 10)}` },
      UpdateExpression: "ADD #f :inc", ExpressionAttributeNames: { "#f": field }, ExpressionAttributeValues: { ":inc": 1 },
    }));
  } catch (err) { console.error("stats error", err?.name || "error"); }
}
// Where a visit came from, as a name from a fixed set. One row per month, `#src#<yyyy-mm>`, a counter per name.
async function countSource(from) {
  try {
    await db.send(new UpdateCommand({
      TableName: TABLE, Key: { email: `#src#${new Date().toISOString().slice(0, 7)}` },
      UpdateExpression: "ADD #f :inc", ExpressionAttributeNames: { "#f": sourceName(from) }, ExpressionAttributeValues: { ":inc": 1 },
    }));
  } catch (err) { console.error("source error", err?.name || "error"); }
}
// A page tells us it is open: `first` once per visit (counts a visit), then once a minute while it is on screen.
async function hit(event, body) {
  if (body.website || isBot(event) || tooLoud(event)) return json(200, { ok: true });
  if (body.first === true) {
    await bump("visits"); await countSource(body.from);
    try { await countVisit(db, { from: body.from, page: body.page, where: whereOf(event) }); }
    catch (err) { console.error("signals error", err?.name || "error"); }
  }
  try {
    await db.send(new UpdateCommand({
      TableName: TABLE, Key: { email: minuteKey(Date.now()) },
      UpdateExpression: "ADD #f :inc SET expiresAt = :x", ExpressionAttributeNames: { "#f": "n" },
      ExpressionAttributeValues: { ":inc": 1, ":x": Math.floor(Date.now() / 1000) + 600 },
    }));
  } catch (err) { console.error("live error", err?.name || "error"); }
  return json(200, { ok: true });
}
// What happened on the page: counts for everyone, a journey only for a visitor who allowed one.
async function signal(event, body) {
  if (isBot(event)) return json(200, { ok: true, keys: [] });
  if (tooLoud(event, Array.isArray(body.events) ? body.events.length : 1)) return json(200, { ok: true, keys: [] });
  try {
    const out = await takeBatch(db, body, { site: "web", where: whereOf(event) });
    return out ? json(200, { ok: true, ...out }) : json(400, { ok: false, error: "Invalid request." });
  } catch (err) {
    console.error("signals error", err?.name || "error");
    return json(500, { ok: false, error: "Could not count that." });
  }
}
// The visitor pressed No, or cleared their choice. The id is random and known only to that browser, so
// whoever has it may delete what it names. `done: false` means there is more: ask again.
async function forget(body) {
  if (!validVid(body.vid)) return json(400, { ok: false, error: "Invalid request." });
  try {
    const { done, email } = await forgetVisitor(db, body.vid);
    if (email) await dropVisitor(db, email, body.vid);
    return json(200, { ok: true, done });
  } catch (err) {
    console.error("forget error", err?.name || "error");
    return json(500, { ok: false, error: "Could not remove it. Please try again." });
  }
}
async function statsRead() {
  try {
    const get = (email) => db.send(new GetCommand({ TableName: TABLE, Key: { email } })).then((r) => r.Item || {});
    const [total, now, before] = await Promise.all([get("#stats"), get(minuteKey(Date.now())), get(minuteKey(Date.now() - 60000))]);
    return json(200, { ok: true, visits: total.visits || 0, signups: total.signups || 0, live: Math.max(now.n || 0, before.n || 0) });
  } catch (err) {
    console.error("stats read error", err?.name || "error");
    return json(500, { ok: false, error: "Could not load the numbers." });
  }
}

// ---- GIF search for the guestbook ----
// The key stays here; the page only ever gets picture addresses. A free GIPHY key allows 100 searches
// an hour for the whole product, so: what a word found is kept for a day (most searches are the same
// few words), and the searches that do reach GIPHY are counted per hour and stopped short of the limit.
const GIPHY_KEY = process.env.GIPHY_KEY || "";
const GIF_HOURLY_CAP = Number(process.env.GIF_HOURLY_CAP || 80);
async function gifs(body) {
  const q = clean(body.q, 50).toLowerCase().replace(/\s+/g, " ");
  if (!GIPHY_KEY) return json(422, { ok: false, error: "GIF search is not set up yet. Paste a GIPHY link." });
  if (q.length < 2) return json(400, { ok: false, error: "Type a word to search." });
  const now = Math.floor(Date.now() / 1000), cacheKey = { email: `#gifq#${q}` };
  try {
    const kept = (await db.send(new GetCommand({ TableName: TABLE, Key: cacheKey }))).Item;
    if (kept?.found && kept.expiresAt > now) return json(200, { ok: true, gifs: JSON.parse(kept.found) });
    await db.send(new UpdateCommand({
      TableName: TABLE, Key: { email: `#gifs#${new Date().toISOString().slice(0, 13)}` },
      UpdateExpression: "ADD n :one SET expiresAt = :x", ConditionExpression: "attribute_not_exists(n) OR n < :max",
      ExpressionAttributeValues: { ":one": 1, ":max": GIF_HOURLY_CAP, ":x": now + 2 * 86400 },
    }));
    // the same count per day, for the usage page in the admin console
    await db.send(new UpdateCommand({ TableName: TABLE, Key: { email: `#gifs#${new Date().toISOString().slice(0, 10)}` }, UpdateExpression: "ADD n :one SET expiresAt = :x", ExpressionAttributeValues: { ":one": 1, ":x": now + 2 * 86400 } }));
    const found = await searchGiphy(GIPHY_KEY, q);
    await db.send(new UpdateCommand({ TableName: TABLE, Key: cacheKey, UpdateExpression: "SET #f = :f, expiresAt = :x", ExpressionAttributeNames: { "#f": "found" }, ExpressionAttributeValues: { ":f": JSON.stringify(found), ":x": now + 86400 } }));
    return json(200, { ok: true, gifs: found });
  } catch (err) {
    if (err?.name === "ConditionalCheckFailedException" || err?.name === "GiphyBusy") return json(429, { ok: false, error: "GIF search is resting for a little while. Paste a GIPHY link, or try again later." });
    console.error("gif search error", err?.name || "error");
    return json(500, { ok: false, error: "Could not search. Paste a GIPHY link." });
  }
}

// ---- Votes on the roadmap ----
// A visitor who is not signed in has one vote, counted by network address. A signed-in person has three.
// The address itself is never stored: only a scrambled form of it, made with a secret that lives in the
// function's settings, and that row deletes itself after six months.
const VOTE_SALT = process.env.VOTE_SALT || "";
// The visitor's address, written into this header by CloudFront itself (infra/cf-api-viewer.js), which
// replaces anything a visitor put there. The function is reachable only through CloudFront.
function visitorAddress(event) {
  const ip = String(event?.headers?.["x-fmw-ip"] || "").trim();
  if (!ip.includes(":")) return ip;
  // one home or phone gets a whole block of IPv6 addresses: count the block, not each address
  const [head, tail = ""] = ip.toLowerCase().split("::");
  const a = head.split(":").filter(Boolean), b = tail.split(":").filter(Boolean);
  const full = ip.includes("::") ? [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill("0"), ...b] : a;
  return full.slice(0, 4).join(":");
}
async function voter(event, body) {
  if (body.token) {
    const who = await checkToken(body.token, { clients: [APP_CLIENT, ADMIN_CLIENT] });
    if (!who) return null;
    return { key: `#voter#user#${who.sub}`, max: VOTES_SIGNED_IN, keep: false };
  }
  const ip = visitorAddress(event);
  if (!ip || !VOTE_SALT) return null;
  return { key: `#voter#ip#${createHash("sha256").update(`${VOTE_SALT}|${ip}`).digest("hex").slice(0, 32)}`, max: VOTES_ANYONE, keep: true };
}
// The roadmap and changelog, when they have been edited in the admin console (one row, `#content`).
// Until then the site shows what it was built with, and `board` is null.
let content = null, contentAt = 0;
async function boardContent() {
  if (!content || Date.now() - contentAt >= SETTINGS_TTL) {
    try {
      const row = (await db.send(new GetCommand({ TableName: TABLE, Key: { email: "#content" } }))).Item;
      content = row?.board ? JSON.parse(row.board) : {}; contentAt = Date.now();
    } catch (err) { console.error("content error", err?.name || "error"); content = content || {}; }
  }
  return content;
}
// the cards that can be voted on: the edited roadmap's, or the built-in list
const open = (b) => b.roadmap.filter((c) => c?.status !== "done");   // a finished card is in the changelog
const voteIds = async () => { const b = await boardContent(); return Array.isArray(b.roadmap) ? open(b).map((c) => c.id) : VOTE_IDS; };
// where a card lies on the owner's canvas and how urgent it is stay in the console
const shown = ({ x, y, priority, ...rest }) => rest;
async function boardRead() {
  const b = await boardContent();
  return json(200, { ok: true, board: Array.isArray(b.roadmap) ? { roadmap: open(b).map(shown), changelog: (b.changelog || []).map(shown) } : null });
}
async function votesRead() {
  try {
    const row = (await db.send(new GetCommand({ TableName: TABLE, Key: { email: "#votes" } }))).Item || {};
    return json(200, { ok: true, votes: Object.fromEntries((await voteIds()).map((id) => [id, Math.max(0, row[id] || 0)])) });
  } catch (err) {
    console.error("votes read error", err?.name || "error");
    return json(500, { ok: false, error: "Could not load the votes." });
  }
}
async function vote(event, body) {
  const who = await voter(event, body);
  if (!who) return json(422, { ok: false, error: body.token ? "Please sign in again to vote." : "Voting is not open from here." });
  const mine = async () => [...((await db.send(new GetCommand({ TableName: TABLE, Key: { email: who.key } }))).Item?.items || [])];
  try {
    if (body.item === undefined) return json(200, { ok: true, mine: await mine(), max: who.max });
    const item = String(body.item);
    if (!(await voteIds()).includes(item)) return json(400, { ok: false, error: "That card cannot be voted on." });
    const off = body.on === false;
    const expires = who.keep ? " SET expiresAt = :x" : "";
    try {
      await db.send(new UpdateCommand({
        TableName: TABLE, Key: { email: who.key },
        UpdateExpression: off ? "DELETE #i :one" : `ADD #i :one${expires}`,
        ConditionExpression: off ? "contains(#i, :id)" : "attribute_not_exists(#i) OR (size(#i) < :most AND NOT contains(#i, :id))",
        ExpressionAttributeNames: { "#i": "items" },
        ExpressionAttributeValues: { ":one": new Set([item]), ":id": item, ...(off ? {} : { ":most": who.max, ...(who.keep ? { ":x": Math.floor(Date.now() / 1000) + 180 * 86400 } : {}) }) },
      }));
    } catch (err) {
      if (err?.name !== "ConditionalCheckFailedException") throw err;
      const have = await mine();
      if (off || have.includes(item)) return json(200, { ok: true, mine: have, max: who.max }); // nothing to change
      return json(422, { ok: false, mine: have, max: who.max, error: who.max === 1 ? "You have used your vote. Take it back from the other card to move it." : `You have used your ${who.max} votes. Take one back to move it.` });
    }
    await db.send(new UpdateCommand({
      TableName: TABLE, Key: { email: "#votes" },
      UpdateExpression: "ADD #v :n", ExpressionAttributeNames: { "#v": item }, ExpressionAttributeValues: { ":n": off ? -1 : 1 },
    }));
    return json(200, { ok: true, mine: await mine(), max: who.max });
  } catch (err) {
    console.error("vote error", err?.name || "error");
    return json(500, { ok: false, error: "Could not save your vote." });
  }
}

// Blog posts published from the admin console, read by the site when it is built. The `#posts` row
// names the published ones and carries a `version` that moves when they change; drafts are never read.
let posts = null, postsAt = 0;
async function postsRead() {
  if (!posts || Date.now() - postsAt >= SETTINGS_TTL) {
    try {
      const get = (email) => db.send(new GetCommand({ TableName: TABLE, Key: { email } })).then((r) => r.Item);
      const meta = (await get("#posts")) || {};
      const found = await Promise.all((meta.slugs || []).slice(0, 300).map((slug) => get(`#post#${slug}`)));
      posts = {
        version: String(meta.version || "0"),
        posts: found.filter((p) => p?.status === "published").map((p) => ({ slug: p.email.slice(6), title: p.title, description: p.description, tag: p.tag, date: p.date, updatedAt: p.updatedAt, cover: p.cover || "", coverAlt: p.coverAlt || "", body: p.body || "" })),
      };
      postsAt = Date.now();
    } catch (err) {
      console.error("posts error", err?.name || "error");
      if (!posts) return json(500, { ok: false, error: "Could not read the posts." });
    }
  }
  return json(200, { ok: true, ...posts });
}

// A busy page then costs one function call per 30 seconds per edge, not two per visitor.
// Browsers are told not to keep them (max-age=0), so a person always asks the CDN.
const shared = (res) => res.statusCode === 200
  ? { ...res, headers: { ...res.headers, "cache-control": "public, max-age=0, s-maxage=30" } }
  : res;

export const handler = async (event) => {
  const method = event?.requestContext?.http?.method || "GET";
  const path = (event?.rawPath || "/").replace(/\/+$/, "");
  const route = path.slice(path.lastIndexOf("/") + 1);
  if (method === "OPTIONS") return json(204, {});

  if (method === "GET") {
    // these lists are public; the admin console on its own address may read them too
    const read = { wall: wallRead, scores: scoresRead, stats: statsRead, votes: votesRead, board: boardRead, posts: postsRead }[route];
    if (read) {
      const res = shared(await read());
      return { ...res, headers: { ...res.headers, "access-control-allow-origin": "https://admin.flexmywork.com", vary: "origin" } };
    }
    return json(400, { ok: false, error: "Unknown route." });
  }
  if (method !== "POST") return json(405, { ok: false, error: "Method not allowed" });

  let body;
  try { body = readBody(event); } catch { return json(400, { ok: false, error: "Invalid request." }); }

  // checked here, once per request, so a form that calls another part (contact, then subscribe) needs one token
  if (CAPTCHA_ROUTES.includes(route) && !(await verifyCaptcha(body.captcha))) return json(400, { ok: false, captcha: true, error: "Please confirm you are not a robot, then try again." });

  const where = whereOf(event);
  if (route === "subscribe") return subscribe(body, where);
  if (route === "unsubscribe") return unsubscribe(body);
  if (route === "preferences") return preferences(body);
  if (route === "wall") return wallWrite(body, where);
  if (route === "scores") return scoresWrite(body);
  if (route === "contact") return contact(body, where);
  if (route === "hit") return hit(event, body);
  if (route === "signal") return signal(event, body);
  if (route === "forget-visitor") return forget(body);
  if (route === "vote") return vote(event, body);
  if (route === "gifs") return gifs(body);
  return json(400, { ok: false, error: "Unknown route." });
};
