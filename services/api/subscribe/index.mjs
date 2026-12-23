// Flexmywork — waitlist subscribe / unsubscribe.
// One Lambda behind a Function URL. Routes by path:
//   POST /subscribe    { email, source }        -> add to the list
//   POST /unsubscribe  { email, token }         -> mark unsubscribed
// Storage: DynamoDB table (PK = email). AWS SDK v3 is bundled in the Node 20 runtime.

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient, PutCommand, UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";
import { randomUUID } from "node:crypto";
import { renderWelcomeEmail } from "./welcome-email.mjs";

const TABLE = process.env.TABLE_NAME || "flexmywork-subscribers";
const FROM_EMAIL = process.env.FROM_EMAIL || "admin@flexmywork.com";
const SITE_URL = process.env.SITE_URL || "https://www.flexmywork.com";
const SEND_WELCOME = process.env.SEND_WELCOME !== "false"; // on unless explicitly disabled
const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const ses = new SESv2Client({});

// Fire-and-forget welcome email. Never let a mail failure fail the signup
// (SES may be in sandbox, missing permission, or the domain not yet verified).
async function sendWelcome(email, token) {
  if (!SEND_WELCOME) return;
  try {
    const unsubscribeUrl = `${SITE_URL}/unsubscribe?e=${encodeURIComponent(email)}&t=${encodeURIComponent(token)}`;
    const { subject, html, text } = renderWelcomeEmail({ siteUrl: SITE_URL, unsubscribeUrl });
    await ses.send(new SendEmailCommand({
      FromEmailAddress: FROM_EMAIL,
      Destination: { ToAddresses: [email] },
      Content: { Simple: {
        Subject: { Data: subject, Charset: "UTF-8" },
        Body: {
          Html: { Data: html, Charset: "UTF-8" },
          Text: { Data: text, Charset: "UTF-8" },
        },
      } },
    }));
  } catch (err) {
    console.error("welcome email error", err?.name || err);
  }
}

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const json = (statusCode, obj) => ({
  statusCode,
  headers: { "content-type": "application/json" },
  body: JSON.stringify(obj),
});

export const handler = async (event) => {
  const method = event?.requestContext?.http?.method || "GET";
  const path = (event?.rawPath || "/").replace(/\/+$/, "") || "/";

  if (method === "OPTIONS") return json(204, {}); // CORS preflight (Function URL adds headers)
  if (method !== "POST") return json(405, { ok: false, error: "Method not allowed" });

  let body = {};
  try {
    const raw = event.isBase64Encoded
      ? Buffer.from(event.body || "", "base64").toString("utf8")
      : (event.body || "{}");
    body = JSON.parse(raw || "{}");
  } catch {
    return json(400, { ok: false, error: "Invalid JSON" });
  }

  const email = String(body.email || "").trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 254) {
    return json(400, { ok: false, error: "Please enter a valid email." });
  }

  const now = new Date().toISOString();

  // --- unsubscribe ---
  if (path.endsWith("/unsubscribe")) {
    try {
      await db.send(new UpdateCommand({
        TableName: TABLE,
        Key: { email },
        UpdateExpression: "SET #s = :u, updatedAt = :t",
        ExpressionAttributeNames: { "#s": "status" },
        ExpressionAttributeValues: { ":u": "unsubscribed", ":t": now },
      }));
      return json(200, { ok: true });
    } catch (err) {
      console.error("unsubscribe error", err?.name || err);
      return json(500, { ok: false, error: "Could not unsubscribe." });
    }
  }

  // --- subscribe (default) ---
  const source = String(body.source || "landing").slice(0, 40);
  const ip = event?.requestContext?.http?.sourceIp || "";
  const token = randomUUID();
  try {
    await db.send(new PutCommand({
      TableName: TABLE,
      Item: { email, status: "active", source, token, ip, createdAt: now, updatedAt: now },
      ConditionExpression: "attribute_not_exists(email)",
    }));
    await sendWelcome(email, token); // new subscriber -> welcome email
    return json(200, { ok: true, already: false });
  } catch (err) {
    if (err?.name === "ConditionalCheckFailedException") {
      // Already on the list — re-activate in case they'd unsubscribed.
      try {
        await db.send(new UpdateCommand({
          TableName: TABLE,
          Key: { email },
          UpdateExpression: "SET #s = :a, updatedAt = :t",
          ExpressionAttributeNames: { "#s": "status" },
          ExpressionAttributeValues: { ":a": "active", ":t": now },
        }));
      } catch (e) { console.error("reactivate error", e?.name || e); }
      return json(200, { ok: true, already: true });
    }
    console.error("subscribe error", err?.name || err);
    return json(500, { ok: false, error: "Something went wrong. Please try again." });
  }
};
