// The narrowed sign-in: what is asked of AWS for one person, and that it is kept and never shared.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { STSClient } from "@aws-sdk/client-sts";

process.env.DATA_ROLE_ARN = "arn:aws:iam::000000000000:role/flexmywork-app-data-role";
const calls = [];
mock.method(STSClient.prototype, "send", async (cmd) => {
  calls.push(cmd.input);
  return { Credentials: { AccessKeyId: `key-${calls.length}`, SecretAccessKey: "s", SessionToken: "t" } };
});
const { tableFor, keyOf, policyFor, fileKey, credentialsFor } = await import("../src/scope.mjs");
const ADA = "11111111-aaaa-4aaa-8aaa-111111111111", BOB = "22222222-bbbb-4bbb-8bbb-222222222222";

test("a key is made only from a real id", () => {
  assert.deepEqual(keyOf(ADA, "PROFILE"), { pk: `USER#${ADA}`, sk: "PROFILE" });
  for (const bad of [undefined, "", "a", "x#y", `${ADA}#`, "USER#1", "../..", 42, "a".repeat(65)]) assert.throws(() => keyOf(bad, "PROFILE"));
});

test("the sign-in is narrowed to one person's rows", async () => {
  const db = await tableFor(ADA);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].RoleArn, process.env.DATA_ROLE_ARN);
  assert.equal(calls[0].DurationSeconds, 900);
  const policy = JSON.parse(calls[0].Policy);
  assert.deepEqual(policy, policyFor(ADA));
  const [rows, kms] = policy.Statement;
  assert.equal(rows.Resource, "arn:aws:dynamodb:ap-south-1:000000000000:table/flexmywork-app");
  assert.deepEqual(rows.Condition, { "ForAllValues:StringEquals": { "dynamodb:LeadingKeys": [`USER#${ADA}`] } });
  assert.ok(!rows.Action.includes("dynamodb:Scan") && !rows.Action.some((a) => a.includes("*")), "no scan, no wildcard");
  assert.ok(kms.Condition.StringEquals["kms:ViaService"].startsWith("dynamodb."), "the key only through the table");
  assert.ok(!calls[0].Policy.includes(BOB));
  assert.equal((await db.config.credentials()).accessKeyId, "key-1", "the table is reached with the narrowed sign-in");
});

test("the support table is narrowed the same way, and a handle can only be put or deleted", () => {
  const policy = policyFor(ADA);
  assert.equal(policy.Statement.length, 5);
  const [rows, , chat, handles] = policy.Statement;
  assert.equal(chat.Resource, "arn:aws:dynamodb:ap-south-1:000000000000:table/flexmywork-support");
  assert.deepEqual(chat.Condition, rows.Condition, "the same one person, in the support table");
  assert.ok(!chat.Action.includes("dynamodb:Scan") && !chat.Action.some((a) => a.includes("*")));
  assert.ok(!JSON.stringify(chat).includes("index"), "no way into the team's inbox index");
  assert.deepEqual([handles.Action, handles.Resource, handles.Condition], [["dynamodb:PutItem", "dynamodb:DeleteItem"], rows.Resource, { "ForAllValues:StringLike": { "dynamodb:LeadingKeys": ["HANDLE#*"] } }], "no read, no query, no update of a handle's row");
  for (const s of policy.Statement) assert.equal(s.Effect, "Allow");
  assert.ok(JSON.stringify(policy).length < 2048, "AWS takes a session policy of at most 2048 characters");
});

test("files: the sign-in reaches one person's folder and nothing else in the bucket", async () => {
  const files = policyFor(ADA).Statement[4];
  assert.deepEqual(files, { Effect: "Allow", Action: ["s3:PutObject", "s3:GetObject", "s3:DeleteObject"], Resource: `arn:aws:s3:::flexmywork-app-files-000000000000/users/${ADA}/*` });
  assert.ok(!JSON.stringify(policyFor(ADA)).includes("s3:List") && !JSON.stringify(policyFor(ADA)).includes("s3:*"), "no listing, no wildcard");
  assert.ok(!JSON.stringify(policyFor(ADA)).includes(BOB));
  process.env.FILES_BUCKET = "some-other-bucket";
  assert.equal(policyFor(ADA).Statement[4].Resource, `arn:aws:s3:::some-other-bucket/users/${ADA}/*`, "the bucket the function is set to use");
  assert.ok(JSON.stringify(policyFor("a".repeat(64))).length < 2048, "still under the limit with the longest id and a set bucket");
  delete process.env.FILES_BUCKET;
  // the name of a stored object is made in one place, from checked parts
  assert.equal(fileKey(ADA, "avatar", "20261225T101500123Z-1a2b3c4d5e6f", "png"), `users/${ADA}/avatar/20261225T101500123Z-1a2b3c4d5e6f.png`);
  for (const bad of [["x#y", "avatar", "20261225T101500123Z-1a2b3c4d5e6f", "png"], [ADA, "secret", "20261225T101500123Z-1a2b3c4d5e6f", "png"], [ADA, "avatar", "../x", "png"], [ADA, "avatar", `../${BOB}/a`, "png"],
    [ADA, "avatar", "20261225T101500123Z-1a2b3c4d5e6f", "p/g"], [ADA, "../avatar", "20261225T101500123Z-1a2b3c4d5e6f", "png"], [ADA, "avatar", "20261225T101500123Z-1a2b3c4d5e6f", ""]]) assert.throws(() => fileKey(...bad));
  // the sign-in that signs addresses is the same narrowed one the table is reached with
  await tableFor(ADA);
  const n = calls.length;
  assert.equal((await credentialsFor(ADA)).accessKeyId, (await (await tableFor(ADA)).config.credentials()).accessKeyId);
  assert.equal(calls.length, n, "and it is not asked for a second time");
});

test("the policy files give the two roles what the code asks for and no more", async () => {
  const { readFileSync } = await import("node:fs");
  const file = (name) => JSON.parse(readFileSync(new URL(`../../../infra/${name}`, import.meta.url), "utf8")).Statement;
  const data = file("app-data-role-policy.json"), own = file("app-api-role-policy.json");
  const table = "arn:aws:dynamodb:ap-south-1:ACCOUNT_ID:table/flexmywork-app";
  // the data role: what a narrowed sign-in may be given at most. The session policy is the same, with one person's id in it.
  const session = policyFor(ADA).Statement;
  const actions = (list, resource, like) => list.filter((s) => [s.Resource].flat().includes(resource) && JSON.stringify(s.Condition).includes(like)).flatMap((s) => [s.Action].flat()).sort();
  assert.deepEqual(actions(data, table, "USER#*"), actions(session, table.replace("ACCOUNT_ID", "000000000000"), `USER#${ADA}`));
  assert.deepEqual(actions(data, table.replace("flexmywork-app", "flexmywork-support"), "USER#*"), actions(session, table.replace("ACCOUNT_ID", "000000000000").replace("flexmywork-app", "flexmywork-support"), `USER#${ADA}`));
  assert.deepEqual(actions(data, table, "HANDLE#*"), ["dynamodb:DeleteItem", "dynamodb:PutItem"]);
  assert.ok(data.every((s) => s.Condition), "nothing in the data role is without a condition");
  // files: the data role may reach people's folders in the one bucket; the session narrows that to one person's
  const s3 = data.filter((s) => JSON.stringify(s.Action).includes("s3:"));
  assert.deepEqual(s3.map((s) => [s.Action, s.Resource, s.Condition]), [[["s3:PutObject", "s3:GetObject", "s3:DeleteObject"], "arn:aws:s3:::flexmywork-app-files-ACCOUNT_ID/users/*", { Bool: { "aws:SecureTransport": "true" } }]]);
  assert.deepEqual(s3[0].Action, session[4].Action, "the same three actions the narrowed sign-in asks for");
  assert.ok(!JSON.stringify(own).includes("s3:"), "the function itself cannot touch the files bucket");
  // the function's own role: one read, of a handle's row, and nothing of any person
  const reads = own.filter((s) => JSON.stringify(s.Action).includes("dynamodb"));
  assert.deepEqual(reads.map((s) => [s.Action, s.Resource, s.Condition]), [["dynamodb:GetItem", table, { "ForAllValues:StringLike": { "dynamodb:LeadingKeys": "HANDLE#*" } }]]);
  assert.ok(!JSON.stringify(own).includes("USER#") && !JSON.stringify(own).includes("flexmywork-support"), "the function itself has no way to a person's rows or to the chat");
});

test("it is kept per person and never shared between people", async () => {
  const again = await tableFor(ADA);
  assert.equal(calls.length, 1, "the second call for the same person asks nothing");
  const other = await tableFor(BOB);
  assert.equal(calls.length, 2);
  assert.notEqual(other, again);
  assert.equal((await other.config.credentials()).accessKeyId, "key-2");
  assert.ok(calls[1].Policy.includes(`USER#${BOB}`) && !calls[1].Policy.includes(ADA));
});

test("it is asked for again once it is old", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  await tableFor(ADA);
  const n = calls.length;
  t.mock.timers.tick(11 * 60 * 1000);
  await tableFor(ADA);
  assert.equal(calls.length, n + 1);
});
