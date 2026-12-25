// One private space per person, held by AWS and not only by our code (docs/architecture.md).
//
// The function's own role cannot touch the table at all. For each request it takes on a second role
// (flexmywork-app-data-role) with a session policy that allows the table only where the partition key
// is exactly USER#<this person's id>. A bug in a query then cannot return someone else's rows: AWS
// refuses it. The narrowed sign-in is kept in memory per person for a few minutes, so a warm function
// does not ask for it on every call.
import { STSClient, AssumeRoleCommand } from "@aws-sdk/client-sts";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";

export const TABLE = process.env.TABLE_NAME || "flexmywork-app";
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
