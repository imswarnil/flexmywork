// One private space per person, held by AWS and not only by our code (docs/architecture.md).
//
// The function's own role cannot touch a person's rows at all (it may only read a public page by its
// exact handle, the journeys of browsers that allowed them, and the stranger's side of talks: see `publicTable` below). For each request it takes on a second role
// (flexmywork-app-data-role) with a session policy that allows the table only where the partition key
// is exactly USER#<this person's id>. A bug in a query then cannot return someone else's rows: AWS
// refuses it. The narrowed sign-in is kept in memory per person for a few minutes, so a warm function
// does not ask for it on every call.
//
// Files work the same way: the same narrowed sign-in may put, get and delete objects under
// users/<this person's id>/ in the files bucket and nothing else there (it cannot even list). Signed
// addresses for uploads and downloads are made with it (bucket.mjs), so no address can reach another
// person's folder, whatever our code asks for.
import { createHash } from "node:crypto";
import { STSClient, AssumeRoleCommand } from "@aws-sdk/client-sts";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";

export const TABLE = process.env.TABLE_NAME || "flexmywork-app";
/** The support chat's own table: the same keys (USER#<sub>), reached through the same narrowed sign-in. */
export const SUPPORT_TABLE = process.env.SUPPORT_TABLE || "flexmywork-support";
/** Talks with people who wrote on a public page (sitechat.mjs): reached the same way, plus what was left at the door, DROP#<sub>. */
export const SITECHAT_TABLE = process.env.SITECHAT_TABLE || "flexmywork-sitechat";
/** The master table of people (services/DATA.md). The app may change a few fields of one row: the person's own. */
export const PEOPLE_TABLE = process.env.PEOPLE_TABLE || "flexmywork-newsletter";
/** Plans (plan-gate.mjs): the app may get a person's own PLAN row there and change nothing (the data role says so). */
export const BILLING_TABLE = process.env.BILLING_TABLE || "flexmywork-billing";
/** The project board (projectboard.mjs): reached only with the function's own sign-in, never with a person's. */
export const PROJECTS_TABLE = process.env.PROJECTS_TABLE || "flexmywork-projects";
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

export const FILE_KINDS = ["project-image", "document", "avatar", "page-cover"];
/** The files bucket, or "" while files are not switched on (the function's setting FILES_BUCKET). */
export const filesBucket = () => process.env.FILES_BUCKET || "";
/** The ONLY place the name of a stored object is made. Every part is checked, so nothing sent can step out of the person's folder. */
export function fileKey(sub, kind, id, ext) {
  if (typeof sub !== "string" || !SUB.test(sub)) throw new Error("bad sub");
  if (!FILE_KINDS.includes(kind) || typeof id !== "string" || !/^\d{8}T\d{9}Z-[0-9a-f]{12}$/.test(id) || typeof ext !== "string" || !/^[a-z0-9]{2,5}$/.test(ext)) throw new Error("bad file");
  return `users/${sub}/${kind}/${id}.${ext}`;
}

/** Where a stranger's message waits until the person's own sign-in takes it in (sitechat.mjs). */
export const dropKey = (sub, sk) => ({ pk: keyOf(sub, sk).pk.replace(/^USER#/, "DROP#"), sk });
/** The bucket of pictures people put on their public page, or "" while that is not switched on (the function's setting SITE_MEDIA_BUCKET). */
export const mediaBucket = () => process.env.SITE_MEDIA_BUCKET || "";
/** A person's folder there. It is in public addresses, so it is made from their id in a way that cannot be turned back. */
export const mediaFolder = (sub) => `p/media/${createHash("sha256").update(keyOf(sub).pk).digest("hex").slice(0, 16)}`;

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

/** The only fields of that row the app may name. `email` is the key; `status`, `createdAt` and `source` are set on a new row and never changed. */
export const PERSON_FIELDS = ["email", "accountId", "accountAt", "lastSeenAt", "seenDays", "opens", "entries", "name", "nameBy", "headline", "place", "visitors", "country", "region", "device", "status", "source", "createdAt", "updatedAt"];
/**
 * The email that names a person's row, from a verified token: lower case, and "" when the pool has not
 * verified it or it holds anything that means something in a key or a policy ("#", "$", "{", "*").
 * Such a person can do everything; their row is just not kept up to date by the app.
 */
export function personEmail(claims) {
  const email = String(claims?.email || "").trim().toLowerCase();
  const verified = claims?.email_verified === true || claims?.email_verified === "true";
  return verified && email.length <= 160 && /^[a-z0-9_][a-z0-9._+'&=~-]*@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(email) ? email : "";
}

/** What the narrowed sign-in may do: this one person's rows, nothing else. `email` comes from personEmail. */
export function policyFor(sub, roleArn = process.env.DATA_ROLE_ARN || "", email = "") {
  const [, partition, , , account] = roleArn.split(":");   // arn:aws:iam::<account>:role/<name>
  return {
    Version: "2012-10-17",
    Statement: [
      // Their rows of the app's table. The table of plans is named here only to save room (2048 characters): the
      // data role gives nothing but GetItem on it, and AWS allows only what both allow.
      {
        Effect: "Allow",
        Action: ["dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:UpdateItem", "dynamodb:DeleteItem", "dynamodb:Query"],
        Resource: [TABLE, BILLING_TABLE].map((t) => `arn:${partition}:dynamodb:${REGION}:${account}:table/${t}`),
        Condition: { "ForAllValues:StringEquals": { "dynamodb:LeadingKeys": [keyOf(sub).pk] } },
      },
      // The table is encrypted with a KMS key. This lets DynamoDB, and only DynamoDB, use it for the rows above.
      { Effect: "Allow", Action: ["kms:Decrypt", "kms:DescribeKey"], Resource: "*", Condition: { StringEquals: { "kms:ViaService": `dynamodb.${REGION}.amazonaws.com` } } },
      // The support chat, and the talks from this person's public page: their rows in those two tables, and what
      // strangers left at their door (DROP#). No one else's.
      {
        Effect: "Allow",
        Action: ["dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:UpdateItem", "dynamodb:DeleteItem", "dynamodb:Query"],
        Resource: [SUPPORT_TABLE, SITECHAT_TABLE].map((t) => `arn:${partition}:dynamodb:${REGION}:${account}:table/${t}`),
        Condition: { "ForAllValues:StringEquals": { "dynamodb:LeadingKeys": [keyOf(sub).pk, dropKey(sub).pk] } },
      },
      // Handles of public pages: put and delete only. No read, no query, no update: whether a handle is
      // free is learned from a put that fails, never by looking.
      {
        Effect: "Allow",
        Action: ["dynamodb:PutItem", "dynamodb:DeleteItem"],
        Resource: `arn:${partition}:dynamodb:${REGION}:${account}:table/${TABLE}`,
        Condition: { "ForAllValues:StringLike": { "dynamodb:LeadingKeys": ["HANDLE#*"] } },
      },
      // Files: this person's own folder and nothing else, and their folder of public pictures (sitemedia.mjs).
      // No listing, and nothing about the buckets themselves.
      {
        Effect: "Allow",
        Action: ["s3:PutObject", "s3:GetObject", "s3:DeleteObject"],
        Resource: [`${filesBucket() || `flexmywork-app-files-${account}`}/users/${keyOf(sub).pk.slice(5)}`, `${mediaBucket() || `flexmywork-site-media-${account}`}/${mediaFolder(sub)}`].map((r) => `arn:${partition}:s3:::${r}/*`),
      },
      // The person's own row in the master table. Which fields (PERSON_FIELDS), and that nothing is read back,
      // is said in the data role (infra/app-data-role-policy.json): AWS allows only what both allow, and
      // this policy has little room left (2048 characters).
      ...(email ? [{
        Effect: "Allow",
        Action: "dynamodb:UpdateItem",
        Resource: `arn:${partition}:dynamodb:${REGION}:${account}:table/${PEOPLE_TABLE}`,
        Condition: { "ForAllValues:StringEquals": { "dynamodb:LeadingKeys": [email] } },
      }] : []),
    ],
  };
}

const sts = new STSClient({});
const kept = new Map();   // sub -> { db, credentials, email, until }

/** The narrowed sign-in for one person: asked of AWS once, then kept for a few minutes. */
async function session(sub, email = "") {
  const now = Date.now();
  const hit = kept.get(sub);
  if (hit && hit.until > now && (!email || hit.email === email)) return hit;
  const roleArn = process.env.DATA_ROLE_ARN;
  if (!roleArn) throw Object.assign(new Error("no data role"), { name: "NoDataRole" });
  const ask = (mail) => sts.send(new AssumeRoleCommand({
    RoleArn: roleArn, RoleSessionName: `user-${sub}`.slice(0, 64), DurationSeconds: 900,
    Policy: JSON.stringify(policyFor(sub, roleArn, mail)),
  }));
  // AWS also packs the policy and has a limit for that we cannot measure here. The app matters more than
  // the row in the master table: a policy refused for its size is asked for again without that part.
  const out = await ask(email).catch((err) => {
    if (!email || !/PackedPolicy|MalformedPolicy|Validation/.test(err?.name || "")) throw err;
    console.error("person error", err.name);
    return ask("");
  });
  const c = out.Credentials;
  const credentials = { accessKeyId: c.AccessKeyId, secretAccessKey: c.SecretAccessKey, sessionToken: c.SessionToken };
  const db = DynamoDBDocumentClient.from(new DynamoDBClient({ credentials }), { marshallOptions: { removeUndefinedValues: true } });
  for (const [k, v] of kept) if (v.until <= now || kept.size >= MAX_KEPT) kept.delete(k);   // drop the stale, and the oldest when full
  const made = { db, credentials, email, until: now + KEEP_MS };
  kept.set(sub, made);
  return made;
}

/** The table, as this one person. Tests pass their own in place of this (makeHandler({ tableFor })). */
export const tableFor = async (sub, email) => (await session(sub, email)).db;
/**
 * The same narrowed sign-in, for signing addresses in this person's folder of the files bucket (bucket.mjs
 * is its only caller). It is good for at least five more minutes when handed out: it lasts 15 and we stop
 * using it at 10.
 */
export const credentialsFor = async (sub) => (await session(sub)).credentials;

let open;
/**
 * The tables as the function itself, for the few things it may do without a person: read a public page by
 * its exact handle (GetItem where the partition key starts with HANDLE#); write, read and delete the
 * rows of one browser in flexmywork-signals (partition key V#); and in flexmywork-sitechat keep its own
 * shelves (LINK#, DESK#, SEEN#) and leave a message at a person's door (PutItem on DROP#, never read)
 * (infra/app-api-role-policy.json). It cannot read, list or write anything else, so a public request can
 * never reach a person's rows.
 */
export function publicTable() {
  return open ||= DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });
}
