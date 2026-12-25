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
const { tableFor, keyOf, policyFor } = await import("../src/scope.mjs");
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
