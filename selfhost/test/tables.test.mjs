// The table by itself: what it understands, and that it refuses what it does not.
import test from "node:test";
import assert from "node:assert/strict";
import { openStore, personTable, run, nobody } from "../src/tables.mjs";

const cmd = (name, input) => new ({ [name]: class { constructor(i) { this.input = i; } } })[name](input);
const all = () => {}, T = "flexmywork-app", K = { pk: "USER#aaaaaaaa", sk: "A" };
const fresh = () => { const s = openStore(":memory:"); return { s, go: (name, input) => run(s, cmd(name, { TableName: T, ...input }), all) }; };
const bad = { name: "ValidationException" }, no = { name: "ConditionalCheckFailedException" };

test("a condition decides, and a failed one changes nothing", () => {
  const { go } = fresh();
  go("PutCommand", { Item: { ...K, rev: 1, gone: undefined }, ConditionExpression: "attribute_not_exists(pk)" });
  assert.throws(() => go("PutCommand", { Item: { ...K, rev: 9 }, ConditionExpression: "attribute_not_exists(pk)" }), no);
  assert.deepEqual(go("GetCommand", { Key: K }).Item, { ...K, rev: 1 });
  const at = (was) => go("UpdateCommand", { Key: K, UpdateExpression: "SET #r = :n", ConditionExpression: "#r = :was", ExpressionAttributeNames: { "#r": "rev" }, ExpressionAttributeValues: { ":n": was + 1, ":was": was }, ReturnValues: "ALL_NEW" });
  assert.equal(at(1).Attributes.rev, 2);
  assert.throws(() => at(1), no);
  assert.throws(() => go("DeleteCommand", { Key: { ...K, sk: "none" }, ConditionExpression: "attribute_exists(pk)" }), no);
  assert.equal(go("DeleteCommand", { Key: K, ReturnValues: "ALL_OLD" }).Attributes.rev, 2);
  assert.equal(go("GetCommand", { Key: K }).Item, undefined);
});

test("AND binds tighter than OR, and a missing field compares as in DynamoDB", () => {
  const { go } = fresh();
  go("PutCommand", { Item: { ...K, a: 1, b: "x" } });
  const holds = (ConditionExpression, values = {}) => { try { go("DeleteCommand", { Key: K, ConditionExpression, ExpressionAttributeValues: values }); } catch (e) { assert.equal(e.name, no.name); return false; } go("PutCommand", { Item: { ...K, a: 1, b: "x" } }); return true; };
  assert.equal(holds("a = :o OR a = :o AND b = :n", { ":o": 1, ":n": "no" }), true);
  assert.equal(holds("(a = :o OR a = :o) AND b = :n", { ":o": 1, ":n": "no" }), false);
  assert.equal(holds("missing < :o", { ":o": 1 }), false);
  assert.equal(holds("missing <> :o", { ":o": 1 }), true);
  assert.equal(holds("a < :text", { ":text": "2" }), false);
  assert.equal(holds("attribute_not_exists(missing) OR missing < :o", { ":o": 1 }), true);
});

test("an update sets, keeps, removes and adds, all from the row as it was", () => {
  const { go } = fresh();
  const up = () => go("UpdateCommand", { Key: K, UpdateExpression: "SET made = if_not_exists(made, :t), seen = :t REMOVE #old ADD #c :one", ExpressionAttributeNames: { "#old": "old", "#c": "c" }, ExpressionAttributeValues: { ":t": Math.random(), ":one": 1 }, ReturnValues: "ALL_NEW" }).Attributes;
  go("PutCommand", { Item: { ...K, old: 1 } });
  const one = up(), two = up();
  assert.equal(one.old, undefined);
  assert.equal(two.c, 2);
  assert.equal(two.made, one.made);
  assert.notEqual(two.seen, one.seen);
});

test("what it does not know is refused, never skipped", () => {
  const { go } = fresh();
  go("PutCommand", { Item: { ...K, a: 1 } });
  const values = { ":v": 1 };
  for (const ConditionExpression of ["contains(a, :v)", "size(a) = :v", "NOT a = :v", "a = :v AND", "a = :v a = :v", "a.b = :v", "a[0] = :v", "a BETWEEN :v AND :v", "a = b", "a = :w", "#n = :v", "(a = :v", ""]) assert.throws(() => go("DeleteCommand", { Key: K, ConditionExpression, ExpressionAttributeValues: values }), bad, ConditionExpression);
  for (const UpdateExpression of ["SET a = a + :v", "SET a = :v, a = :v", "SET pk = :v", "DELETE a :v", "SET a = list_append(a, :v)", "ADD a :v, a :v", "", undefined]) assert.throws(() => go("UpdateCommand", { Key: K, UpdateExpression, ExpressionAttributeValues: values }), bad, UpdateExpression);
  for (const more of [{ FilterExpression: "a = :v" }, { IndexName: "x" }, { ProjectionExpression: "a.b" }, { ProjectionExpression: "a," }, { Select: "ALL_ATTRIBUTES" }, { KeyConditionExpression: "sk = :v" }, { KeyConditionExpression: "pk = :pk AND sk > :pk" }, { ExpressionAttributeValues: { ":pk": K.pk, ":unused": 1 } }]) assert.throws(() => go("QueryCommand", { KeyConditionExpression: "pk = :pk", ExpressionAttributeValues: { ":pk": K.pk }, ...more }), bad, JSON.stringify(more));
  assert.throws(() => go("ScanCommand", {}), bad);
  assert.throws(() => go("TransactWriteCommand", {}), bad);
  assert.throws(() => go("PutCommand", { Item: { ...K, days: new Set([1]) } }), bad);
  assert.throws(() => go("PutCommand", { Item: { ...K, n: NaN } }), bad);
  assert.throws(() => go("PutCommand", { Item: { pk: "USER#aaaaaaaa" } }), bad);
  assert.deepEqual(go("GetCommand", { Key: K }).Item, { ...K, a: 1 });
});

test("a query pages both ways, counts, and does not read % or _ as anything special", () => {
  const { go } = fresh();
  for (const sk of ["E#1", "E#2", "E#3", "E_4", "F#1"]) go("PutCommand", { Item: { pk: K.pk, sk } });
  go("PutCommand", { Item: { pk: "USER#bbbbbbbb", sk: "E#9" } });
  const q = (more, prefix = "E#") => go("QueryCommand", { KeyConditionExpression: "pk = :pk AND begins_with(sk, :e)", ExpressionAttributeValues: { ":pk": K.pk, ":e": prefix }, ...more });
  const one = q({ ScanIndexForward: false, Limit: 2 });
  assert.deepEqual(one.Items.map((r) => r.sk), ["E#3", "E#2"]);
  const two = q({ ScanIndexForward: false, Limit: 2, ExclusiveStartKey: one.LastEvaluatedKey });
  assert.deepEqual([two.Items.map((r) => r.sk), two.LastEvaluatedKey], [["E#1"], undefined]);
  assert.deepEqual(q({}).Items.map((r) => r.sk), ["E#1", "E#2", "E#3"]);
  assert.equal(q({ Select: "COUNT" }).Count, 3);
  assert.equal(q({}, "E_").Count, 1);
  assert.deepEqual(q({ Limit: 1, ProjectionExpression: "sk, missing" }).Items, [{ sk: "E#1" }]);
  assert.throws(() => q({ ExclusiveStartKey: { pk: "USER#bbbbbbbb", sk: "E#9" } }), bad);
});

test("a table made for one person refuses every other key", async () => {
  const s = openStore(":memory:"), ada = "aaaaaaaa-1111", bob = "bbbbbbbb-2222", t = personTable(s, ada), denied = { name: "AccessDeniedException" };
  await personTable(s, bob).send(cmd("PutCommand", { TableName: T, Item: { pk: `USER#${bob}`, sk: "PROFILE", name: "Bob" } }));
  for (const c of [
    cmd("GetCommand", { TableName: T, Key: { pk: `USER#${bob}`, sk: "PROFILE" } }),
    cmd("PutCommand", { TableName: T, Item: { pk: `USER#${bob}`, sk: "PROFILE" } }),
    cmd("UpdateCommand", { TableName: T, Key: { pk: `USER#${bob}`, sk: "PROFILE" }, UpdateExpression: "SET a = :a", ExpressionAttributeValues: { ":a": 1 } }),
    cmd("DeleteCommand", { TableName: T, Key: { pk: `USER#${bob}`, sk: "PROFILE" } }),
    cmd("QueryCommand", { TableName: T, KeyConditionExpression: "pk = :x", ExpressionAttributeValues: { ":x": `USER#${bob}` } }),
    cmd("GetCommand", { TableName: T, Key: { pk: "HANDLE#bob", sk: "SITE" } }),
    cmd("GetCommand", { TableName: "accounts", Key: { pk: `USER#${ada}`, sk: "PROFILE" } }),
  ]) await assert.rejects(t.send(c), denied);
  assert.equal(s.get(T, `USER#${bob}`, "PROFILE").name, "Bob");
  await assert.rejects(nobody().send(cmd("GetCommand", { TableName: T, Key: { pk: `USER#${ada}`, sk: "PROFILE" } })), denied);
  assert.throws(() => personTable(s, "x"), /bad sub/);
});

test("rows that have ended are swept, the rest stay", () => {
  const { s, go } = fresh();
  go("PutCommand", { Item: { ...K, expiresAt: 1 } });
  go("PutCommand", { Item: { ...K, sk: "B", expiresAt: Math.floor(Date.now() / 1000) + 60 } });
  go("PutCommand", { Item: { ...K, sk: "C" } });
  s.sweep();
  assert.deepEqual(s.list(T, K.pk, "", { limit: 9 }).map((r) => r.sk), ["C", "B"]);
});
