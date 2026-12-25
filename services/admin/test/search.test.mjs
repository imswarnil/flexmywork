// Search, checked through the handler without AWS: the same fakes as the pages, and a look at what comes back.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { CognitoIdentityProviderClient } from "@aws-sdk/client-cognito-identity-provider";
import { ISSUER, ADMIN_CLIENT } from "../../api/src/token.mjs";

const board = { roadmap: [{ id: "dark-mode", title: "Dark mode", note: "For late evenings." }, { id: "work-log", title: "The work log", note: "A line a day." }], changelog: [{ id: "first", date: "2026-12-25", title: "The site", points: ["A dark footer."] }] };
const list = [
  ...Array.from({ length: 9 }, (_, i) => ({ email: `dana${i}@example.com`, status: "active", token: "secret-token", createdAt: `2026-12-0${i + 1}T00:00:00Z` })),
  { email: "zed@example.com", status: "unsubscribed", createdAt: "2026-11-01T00:00:00Z" },
  { email: "walt@example.com", status: "active", createdAt: "2026-11-02T00:00:00Z", wall: "1", message: "Dark themes are the best", noteAt: "2026-12-24T10:00:00Z" },
  { email: "#campaign#2026-12-25T10:00:00.000Z#aaaaaaaa", subject: "Dark days, bright log", state: "draft", body: "Hello" },
  { email: "#post#dark-patterns", title: "No dark patterns", description: "How we keep the product honest.", tag: "Notes", status: "draft", date: "2027-01-05", body: "The secret body of the post" },
  { email: "#content", board: JSON.stringify(board) },
];
const contact = [
  { id: "m1", createdAt: "2026-12-24T09:00:00Z", status: "new", name: "Cy", email: "darkhorse@example.com", topic: "idea", message: "Please add a dark theme. " + "It would help a lot. ".repeat(20) },
  { id: "m2", createdAt: "2026-12-23T09:00:00Z", status: "new", name: "Dee", email: "dee@example.com", topic: "question", message: "When does it open?" },
];
let scans = 0, contactDown = false;
mock.method(DynamoDBDocumentClient.prototype, "send", async (cmd) => {
  const i = cmd.input, name = cmd.constructor.name, v = i.ExpressionAttributeValues || {};
  if (name === "ScanCommand") {
    scans += 1;
    if (i.TableName === "flexmywork-contact") { if (contactDown) throw new Error("down"); return { Items: contact }; }
    if (v[":p"]) return { Items: list.filter((r) => r.email.startsWith(v[":p"])) };
    return { Items: list.filter((r) => r.status && !r.email.startsWith("#")) };
  }
  if (name === "QueryCommand") return { Items: list.filter((r) => r.wall) };
  if (name === "GetCommand") return { Item: list.find((r) => r.email === i.Key.email) };
  if (name === "UpdateCommand") return {};
  throw new Error("unexpected " + name);
});
mock.method(CognitoIdentityProviderClient.prototype, "send", async (cmd) => {
  const name = cmd.constructor.name;
  if (name === "ListUsersCommand") return { Users: [{ Username: "u-1", Enabled: true, UserStatus: "CONFIRMED", UserCreateDate: new Date(), Attributes: [{ Name: "sub", Value: "u-1" }, { Name: "email", Value: "dark.owl@example.com" }] }] };
  if (name === "ListGroupsCommand") return { Groups: [] };
  throw new Error("unexpected " + name);
});

const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwks = [{ ...publicKey.export({ format: "jwk" }), kid: "k1" }];
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const body = `${b64({ alg: "RS256", kid: "k1" })}.${b64({ iss: ISSUER, token_use: "id", aud: ADMIN_CLIENT, sub: "owner-1", "cognito:groups": ["owner"], exp: Math.floor(Date.now() / 1000) + 600 })}`;
const token = `${body}.${sign("RSA-SHA256", Buffer.from(body), privateKey).toString("base64url")}`;
const { makeHandler } = await import("../src/handler.mjs");
const handler = makeHandler({ jwks });
const call = async (route, send) => { const res = await handler({ requestContext: { http: { method: "POST" } }, headers: { "x-fmw-token": token }, rawPath: "/api/" + route, body: JSON.stringify(send) }); return { status: res.statusCode, text: res.body, ...JSON.parse(res.body) }; };
const search = (q) => call("search", { q });

test("a search needs two letters, and is never longer than a line", async () => {
  for (const q of ["", " ", "d", " d ", 7, null, ["dark"], "x".repeat(81)]) assert.equal((await search(q)).status, 400);
  assert.equal(scans, 0, "nothing was read for them");
});

test("one word looks across every kind, and each result says where it opens", async () => {
  const d = await search("  DARK ");
  assert.equal(d.status, 200);
  assert.deepEqual(d.results.map((r) => [r.kind, r.section, r.id]), [
    ["account", "accounts", "u-1"], ["message", "messages", "m1"], ["note", "guestbook", d.results.find((r) => r.kind === "note").id],
    ["newsletter", "newsletter", "2026-12-25T10:00:00.000Z#aaaaaaaa"], ["post", "blog", "dark-patterns"], ["roadmap", "roadmap", "dark-mode"], ["changelog", "changelog", "first"],
  ]);
  for (const r of d.results) assert.deepEqual(Object.keys(r), ["kind", "title", "detail", "section", "id"]);
  assert.equal(d.results.find((r) => r.kind === "changelog").title, "The site", "found by one of its lines");
});

test("at most a few of each kind", async () => {
  const d = await search("dana");
  assert.deepEqual([d.results.length, d.results.every((r) => r.kind === "user")], [5, true]);
  assert.equal((await search("example.com")).results.filter((r) => r.kind === "user").length, 5);
});

test("nothing extra comes back: no message address, no note writer, no link secret, no post text, short lines", async () => {
  const d = await search("dark");
  assert.ok(!d.text.includes("darkhorse"), "a message is not found by its address, and the address is not returned");
  assert.ok(!d.text.includes("walt@"), "a note is named by a scramble, not by who wrote it");
  assert.match(d.results.find((r) => r.kind === "note").id, /^[a-f0-9]{20}$/);
  assert.ok(d.results.every((r) => r.title.length <= 140 && r.detail.length <= 140));
  assert.ok(d.results.find((r) => r.kind === "message").detail.endsWith("…"), "a long message is cut");
  assert.equal((await search("darkhorse")).results.length, 0);
  for (const q of ["secret", "tok", "hello"]) assert.equal((await search(q)).results.length, 0, "link secrets and the text of posts and newsletters are not searched");
  assert.ok(!(await search("example")).text.includes("secret-token"));
  assert.deepEqual((await search("dee")).results.map((r) => [r.kind, r.title]), [["message", "Dee"]]);
});

test("typing does not read the tables once per letter; a change reads them again", async () => {
  await search("da");
  const before = scans;
  for (const q of ["dar", "dark", "dark m", "zed"]) await search(q);
  assert.equal(scans, before, "kept for half a minute");
  await call("message", { id: "m1", status: "done" });
  await search("dark");
  assert.ok(scans > before);
});

test("one part that cannot be read leaves the rest of the search working", async () => {
  await call("message", { id: "m1", status: "new" });
  contactDown = true;
  const d = await search("dark");
  contactDown = false;
  assert.equal(d.status, 200);
  assert.ok(d.results.some((r) => r.kind === "post") && !d.results.some((r) => r.kind === "message"));
});
