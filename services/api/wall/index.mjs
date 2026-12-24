// Flexmywork wall: a temporary guestbook for the launch page.
//   GET  /wall                      -> { notes: [{ message, name, createdAt }] }  newest first
//   POST /wall  { message, name?, email }  -> add a note (email must already be on the list)
// Storage: DynamoDB table (PK "pk" = "wall", SK "sk" = createdAt#id), with TTL on "expiresAt"
// so notes delete themselves after 30 days. A note is accepted only from an email that is an
// active subscriber (the page signs it up through /subscribe first). The email is checked here
// and never stored with the note.

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { randomUUID } from "node:crypto";

const TABLE = process.env.WALL_TABLE || "flexmywork-wall";
const SUBSCRIBERS = process.env.TABLE_NAME || "flexmywork-subscribers";
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const KEEP_DAYS = Number(process.env.WALL_KEEP_DAYS || 30);
const MAX_NOTES = 30;
const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));

const json = (statusCode, obj) => ({
  statusCode,
  headers: { "content-type": "application/json", "cache-control": "no-store" },
  body: JSON.stringify(obj),
});
// collapse whitespace and drop control characters; the page renders notes as plain text
const clean = (v, max) => String(v || "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const LINK_RE = /(https?:\/\/|www\.)/i;

// Is this email an active subscriber? Notes and scores are only accepted from people on the list.
async function isSubscriber(email) {
  if (!EMAIL_RE.test(email) || email.length > 254) return false;
  const sub = await db.send(new GetCommand({ TableName: SUBSCRIBERS, Key: { email }, ProjectionExpression: "#s", ExpressionAttributeNames: { "#s": "status" } }));
  return sub.Item?.status === "active";
}

// --- typing game scores: same table, pk "scores", one row per email holding their best ---
//   GET  /scores                              -> { top: [{ name, score, wpm }] }  best three
//   POST /scores { email, name?, score, wpm } -> keeps the score if it beats their previous best
// Scores come from the browser, so they can be faked: check a winner before giving a prize.
async function scores(event, method) {
  if (method === "GET") {
    try {
      const out = await db.send(new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: "pk = :p",
        ExpressionAttributeValues: { ":p": "scores" },
        ProjectionExpression: "#n, score, wpm",
        ExpressionAttributeNames: { "#n": "name" },
      }));
      const top = (out.Items || []).sort((a, b) => b.score - a.score).slice(0, 3)
        .map((r) => ({ name: r.name || "Anonymous", score: r.score, wpm: r.wpm }));
      return json(200, { ok: true, top });
    } catch (err) {
      console.error("scores read error", err?.name || err);
      return json(500, { ok: false, error: "Could not load scores." });
    }
  }
  if (method !== "POST") return json(405, { ok: false, error: "Method not allowed" });
  let body = {};
  try {
    const raw = event.isBase64Encoded ? Buffer.from(event.body || "", "base64").toString("utf8") : (event.body || "{}");
    body = JSON.parse(raw || "{}");
  } catch { return json(400, { ok: false, error: "Invalid JSON" }); }

  const email = String(body.email || "").trim().toLowerCase();
  const name = clean(body.name, 24);
  const score = Math.floor(Number(body.score));
  const wpm = Math.floor(Number(body.wpm));
  if (!(score > 0 && score <= 200000) || !(wpm >= 0 && wpm <= 250) || LINK_RE.test(name)) {
    return json(400, { ok: false, error: "That score could not be saved." });
  }
  try {
    if (!(await isSubscriber(email))) return json(403, { ok: false, error: "Sign up with your email first." });
    await db.send(new UpdateCommand({
      TableName: TABLE,
      Key: { pk: "scores", sk: email },
      UpdateExpression: "SET score = :s, wpm = :w, #n = :n, updatedAt = :t",
      ConditionExpression: "attribute_not_exists(score) OR score < :s",
      ExpressionAttributeNames: { "#n": "name" },
      ExpressionAttributeValues: { ":s": score, ":w": wpm, ":n": name, ":t": new Date().toISOString() },
    }));
    return json(200, { ok: true, best: true });
  } catch (err) {
    if (err?.name === "ConditionalCheckFailedException") return json(200, { ok: true, best: false });
    console.error("scores write error", err?.name || err);
    return json(500, { ok: false, error: "Could not save your score." });
  }
}

export const handler = async (event) => {
  const method = event?.requestContext?.http?.method || "GET";
  if (method === "OPTIONS") return json(204, {});
  const path = (event?.rawPath || "/").replace(/\/+$/, "");
  if (path.endsWith("/scores")) return scores(event, method);

  if (method === "GET") {
    try {
      const out = await db.send(new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: "pk = :p",
        ExpressionAttributeValues: { ":p": "wall" },
        ScanIndexForward: false,
        Limit: MAX_NOTES,
      }));
      const nowSec = Math.floor(Date.now() / 1000);
      const notes = (out.Items || [])
        .filter((n) => n.expiresAt > nowSec) // TTL deletion can lag by a day or two
        .map((n) => ({ message: n.message, name: n.name, createdAt: n.createdAt }));
      return json(200, { ok: true, notes });
    } catch (err) {
      console.error("wall read error", err?.name || err);
      return json(500, { ok: false, error: "Could not load the wall." });
    }
  }

  if (method !== "POST") return json(405, { ok: false, error: "Method not allowed" });

  let body = {};
  try {
    const raw = event.isBase64Encoded ? Buffer.from(event.body || "", "base64").toString("utf8") : (event.body || "{}");
    body = JSON.parse(raw || "{}");
  } catch {
    return json(400, { ok: false, error: "Invalid JSON" });
  }

  const message = clean(body.message, 280);
  const name = clean(body.name, 40);
  if (message.length < 2) return json(400, { ok: false, error: "Write a few words first." });
  if (LINK_RE.test(message) || LINK_RE.test(name)) return json(400, { ok: false, error: "Links are not allowed on the wall." });

  const email = String(body.email || "").trim().toLowerCase();

  const now = new Date();
  const createdAt = now.toISOString();
  try {
    if (!(await isSubscriber(email))) return json(403, { ok: false, error: "Sign up with your email first, then post." });

    await db.send(new PutCommand({
      TableName: TABLE,
      Item: {
        pk: "wall",
        sk: `${createdAt}#${randomUUID()}`,
        message, name, createdAt,
        expiresAt: Math.floor(now.getTime() / 1000) + KEEP_DAYS * 86400,
      },
    }));
    return json(200, { ok: true });
  } catch (err) {
    console.error("wall write error", err?.name || err);
    return json(500, { ok: false, error: "Could not post your note." });
  }
};
