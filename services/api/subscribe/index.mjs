// Flexmywork — waitlist subscribe / unsubscribe.
// One Lambda behind a Function URL. Routes by path:
//   POST /subscribe    { email, source }        -> add to the list
//   POST /unsubscribe  { email, token }         -> mark unsubscribed
// Storage: DynamoDB table (PK = email). AWS SDK v3 is bundled in the Node 20 runtime.

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient, PutCommand, UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { randomUUID } from "node:crypto";

const TABLE = process.env.TABLE_NAME || "flexmywork-subscribers";
const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));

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
  try {
    await db.send(new PutCommand({
      TableName: TABLE,
      Item: { email, status: "active", source, token: randomUUID(), ip, createdAt: now, updatedAt: now },
      ConditionExpression: "attribute_not_exists(email)",
    }));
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
