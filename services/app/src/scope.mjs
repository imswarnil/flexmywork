// One private space per person, held by AWS and not only by our code (docs/architecture.md).
//
// The function's own role cannot touch a person's rows at all (it may only read a public page by its
// exact handle: see `publicTable` below). For each request it takes on a second role
// (flexmywork-app-data-role) with a session policy that allows the table only where the partition key
// is exactly USER#<this person's id>. A bug in a query then cannot return someone else's rows: AWS
// refuses it. The narrowed sign-in is kept in memory per person for a few minutes, so a warm function
// does not ask for it on every call.
import { STSClient, AssumeRoleCommand } from "@aws-sdk/client-sts";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";

export const TABLE = process.env.TABLE_NAME || "flexmywork-app";
/** The support chat's own table: the same keys (USER#<sub>), reached through the same narrowed sign-in. */
export const SUPPORT_TABLE = process.env.SUPPORT_TABLE || "flexmywork-support";
const REGION = process.env.AWS_REGION || "ap-south-1";
const KEEP_MS = 10 * 60 * 1000;   // the sign-in lasts 15 minutes (the shortest AWS gives); we stop using it at 10
const MAX_KEPT = 200;             // people remembered by one warm function

/** A person's id as the user pool writes it. Anything else never becomes a key. */
export const SUB = /^[0-9A-Za-z-]{8,64}$/;

/** The ONLY place a table key is made. `sub` is the id from the verified token, never from the request. */
export function keyOf(sub, sk) {
  if (typeof sub !== "string" || !SUB.test(sub)) throw new Error("bad sub");
  return { pk: `USER#${sub}`, sk };
}

/** A public page's handle: 3 to 30 of a-z, 0-9 and -, a letter or number at each end, never two dashes together. */
export const HANDLE = /^[a-z0-9](?:[a-z0-9]|-(?!-)){1,28}[a-z0-9]$/;
/**
 * The key of the one row kept outside every person's space: who holds a handle, and the copy of their
 * page that anyone may read. A person's sign-in may only put and delete here (never read); site.mjs does
 * both with a condition, so a handle is given once and only its holder can change or free it.
 */
export function handleKey(handle) {
  if (typeof handle !== "string" || !HANDLE.test(handle)) throw new Error("bad handle");
  return { pk: `HANDLE#${handle}`, sk: "SITE" };
}

/** What the narrowed sign-in may do: this one person's rows, nothing else. */
export function policyFor(sub, roleArn = process.env.DATA_ROLE_ARN || "") {
  const [, partition, , , account] = roleArn.split(":");   // arn:aws:iam::<account>:role/<name>
  return {
    Version: "2012-10-17",
    Statement: [
      {
        Effect: "Allow",
        Action: ["dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:UpdateItem", "dynamodb:DeleteItem", "dynamodb:Query"],
        Resource: `arn:${partition}:dynamodb:${REGION}:${account}:table/${TABLE}`,
        Condition: { "ForAllValues:StringEquals": { "dynamodb:LeadingKeys": [keyOf(sub).pk] } },
      },
      // The table is encrypted with a KMS key. This lets DynamoDB, and only DynamoDB, use it for the rows above.
      { Effect: "Allow", Action: ["kms:Decrypt", "kms:DescribeKey"], Resource: "*", Condition: { StringEquals: { "kms:ViaService": `dynamodb.${REGION}.amazonaws.com` } } },
      // The support chat: this person's messages and thread in its own table, and no one else's.
      {
        Effect: "Allow",
        Action: ["dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:UpdateItem", "dynamodb:DeleteItem", "dynamodb:Query"],
        Resource: `arn:${partition}:dynamodb:${REGION}:${account}:table/${SUPPORT_TABLE}`,
        Condition: { "ForAllValues:StringEquals": { "dynamodb:LeadingKeys": [keyOf(sub).pk] } },
      },
      // Handles of public pages: put and delete only. No read, no query, no update: whether a handle is
      // free is learned from a put that fails, never by looking.
      {
        Effect: "Allow",
        Action: ["dynamodb:PutItem", "dynamodb:DeleteItem"],
        Resource: `arn:${partition}:dynamodb:${REGION}:${account}:table/${TABLE}`,
        Condition: { "ForAllValues:StringLike": { "dynamodb:LeadingKeys": ["HANDLE#*"] } },
      },
    ],
  };
}

const sts = new STSClient({});
const kept = new Map();   // sub -> { db, until }

/** The table, as this one person. Tests pass their own in place of this (makeHandler({ tableFor })). */
export async function tableFor(sub) {
  const now = Date.now();
  const hit = kept.get(sub);
  if (hit && hit.until > now) return hit.db;
  const roleArn = process.env.DATA_ROLE_ARN;
  if (!roleArn) throw Object.assign(new Error("no data role"), { name: "NoDataRole" });
  const out = await sts.send(new AssumeRoleCommand({
    RoleArn: roleArn, RoleSessionName: `user-${sub}`.slice(0, 64), DurationSeconds: 900,
    Policy: JSON.stringify(policyFor(sub, roleArn)),
  }));
  const c = out.Credentials;
  const db = DynamoDBDocumentClient.from(
    new DynamoDBClient({ credentials: { accessKeyId: c.AccessKeyId, secretAccessKey: c.SecretAccessKey, sessionToken: c.SessionToken } }),
    { marshallOptions: { removeUndefinedValues: true } },
  );
  for (const [k, v] of kept) if (v.until <= now || kept.size >= MAX_KEPT) kept.delete(k);   // drop the stale, and the oldest when full
  kept.set(sub, { db, until: now + KEEP_MS });
  return db;
}

let open;
/**
 * The table as the function itself, for the one thing it may do without a person: read a public page by
 * its exact handle (GetItem where the partition key starts with HANDLE#; infra/app-api-role-policy.json).
 * It cannot read, list or write anything else, so a public request can never reach a person's rows.
 */
export function publicTable() {
  return open ||= DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });
}
