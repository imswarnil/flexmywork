// Accounts, checked without AWS: the sign-in service is replaced by a small fake pool.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { CognitoIdentityProviderClient } from "@aws-sdk/client-cognito-identity-provider";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";

const user = (name, email, extra = {}) => ({ Username: name, Enabled: true, UserStatus: "CONFIRMED", UserCreateDate: new Date("2026-12-01T10:00:00Z"), UserLastModifiedDate: new Date("2026-12-02T10:00:00Z"), Attributes: [{ Name: "sub", Value: name }, { Name: "email", Value: email }], ...extra });
const users = new Map([
  ["u-owner", user("u-owner", "owner@example.com")],
  ["u-owner2", user("u-owner2", "second-owner@example.com")],
  ["u-admin", user("u-admin", "admin@example.com", { UserCreateDate: new Date("2026-12-10T10:00:00Z") })],
  ["u-ada", user("u-ada", "ada@example.com", { UserStatus: "FORCE_CHANGE_PASSWORD", UserCreateDate: new Date("2026-12-20T10:00:00Z") })],
  ["u-bob", user("u-bob", "bob@example.com", { Enabled: false })],
]);
const groups = { owner: ["u-owner", "u-owner2"], admin: ["u-admin"] };
const sent = [];
let groupsDown = false;
const gone = () => Object.assign(new Error("no"), { name: "UserNotFoundException" });
mock.method(CognitoIdentityProviderClient.prototype, "send", async (cmd) => {
  const i = cmd.input, name = cmd.constructor.name;
  sent.push({ name, ...i });
  assert.equal(i.UserPoolId, "ap-south-1_UdlcFcDxy", "only our pool is ever asked");
  if (name === "ListUsersCommand") { const all = [...users.values()], from = Number(i.PaginationToken || 0); return { Users: all.slice(from, from + 2), PaginationToken: from + 2 < all.length ? String(from + 2) : undefined }; }
  if (name === "ListGroupsCommand") return { Groups: Object.keys(groups).map((GroupName) => ({ GroupName })) };
  if (name === "ListUsersInGroupCommand") return { Users: groups[i.GroupName].map((Username) => ({ Username })) };
  const u = [...users.values()].find((x) => x.Username === i.Username || x.Attributes[1].Value === i.Username);
  if (name === "AdminCreateUserCommand") {
    if (i.MessageAction === "RESEND") { if (!u) throw gone(); if (u.UserStatus === "CONFIRMED") throw Object.assign(new Error("no"), { name: "UnsupportedUserStateException" }); return {}; }
    if (u) throw Object.assign(new Error("no"), { name: "UsernameExistsException" });
    users.set("u-new", user("u-new", i.Username, { UserStatus: "FORCE_CHANGE_PASSWORD" })); return {};
  }
  if (!u) throw gone();
  if (name === "AdminGetUserCommand") return { Username: u.Username, Enabled: u.Enabled, UserStatus: u.UserStatus, UserAttributes: u.Attributes };
  if (name === "AdminListGroupsForUserCommand") { if (groupsDown) throw new Error("down"); return { Groups: Object.entries(groups).filter(([, m]) => m.includes(u.Username)).map(([GroupName]) => ({ GroupName })) }; }
  if (name === "AdminDisableUserCommand") { u.Enabled = false; return {}; }
  if (name === "AdminEnableUserCommand") { u.Enabled = true; return {}; }
  if (name === "AdminDeleteUserCommand") { users.delete(u.Username); return {}; }
  throw new Error("unexpected " + name);
});

const marks = new Map();
mock.method(DynamoDBDocumentClient.prototype, "send", async (cmd) => {
  assert.deepEqual([cmd.constructor.name, cmd.input.TableName, cmd.input.Item.sk], ["PutCommand", "flexmywork-support", "SHUT"]);
  marks.set(cmd.input.Item.pk, cmd.input.Item); return {};
});

const acc = await import("../src/accounts.mjs");
const { makeHandler } = await import("../src/handler.mjs");
const read = (res) => ({ status: res.statusCode, ...JSON.parse(res.body) });
const me = { sub: "u-admin", email: "admin@example.com", "cognito:username": "u-admin", "cognito:groups": ["admin"] };
const did = (name) => sent.filter((c) => c.name === name).length;

test("the account routes need a token like every other", async () => {
  const handler = makeHandler({ jwks: [] });
  for (const [method, path] of [["GET", "/api/accounts"], ["GET", "/api/app-usage"], ["POST", "/api/search"], ["POST", "/api/account-invite"], ["POST", "/api/account-disable"], ["POST", "/api/account-enable"], ["POST", "/api/account-remove"]])
    assert.equal((await handler({ requestContext: { http: { method } }, headers: {}, rawPath: path, body: "{}" })).statusCode, 401);
  assert.equal(sent.length, 0, "the sign-in service was not asked");
});

test("the list: address, three plain states, dates and groups, newest first, and no last sign-in", async () => {
  const d = read(await acc.accountList(me));
  assert.deepEqual(d.accounts.map((a) => [a.email, a.status, a.groups.join()]), [["ada@example.com", "waiting", ""], ["admin@example.com", "confirmed", "admin"], ["owner@example.com", "confirmed", "owner"], ["second-owner@example.com", "confirmed", "owner"], ["bob@example.com", "disabled", ""]]);
  assert.deepEqual(Object.keys(d.accounts[0]).sort(), ["changed", "created", "email", "groups", "id", "locked", "status", "you"]);
  assert.deepEqual(d.accounts.filter((a) => a.you).map((a) => a.email), ["admin@example.com"]);
  assert.deepEqual(d.accounts.filter((a) => a.locked).map((a) => a.email), ["owner@example.com", "second-owner@example.com"]);
  assert.equal(did("ListUsersCommand"), 3, "every page of the pool was read");
  assert.ok(!/last.?sign|lastLogin/i.test(JSON.stringify(d)), "the sign-in service does not report it, so it is not made up");
});

test("you cannot disable or remove yourself", async () => {
  for (const fn of [acc.accountDisable, acc.accountRemove]) {
    assert.match(read(await fn({ id: "u-admin", confirm: "admin@example.com" }, me)).error, /your own account/);
    // the same person named another way: by address in the token, or by the name the token carries
    assert.equal(read(await fn({ id: "u-admin", confirm: "admin@example.com" }, { sub: "other", email: "ADMIN@example.com" })).status, 400);
    assert.equal(read(await fn({ id: "u-admin", confirm: "admin@example.com" }, { sub: "other", "cognito:username": "u-admin" })).status, 400);
  }
  assert.equal(did("AdminDisableUserCommand") + did("AdminDeleteUserCommand"), 0);
  assert.equal(users.get("u-admin").Enabled, true);
});

test("an owner account cannot be disabled or removed, by an admin or by another owner", async () => {
  for (const who of [me, { sub: "u-owner2", email: "second-owner@example.com", "cognito:groups": ["owner"] }]) {
    assert.match(read(await acc.accountDisable({ id: "u-owner" }, who)).error, /owner account cannot be disabled/);
    assert.match(read(await acc.accountRemove({ id: "u-owner", confirm: "owner@example.com" }, who)).error, /owner account cannot be removed/);
  }
  assert.equal(did("AdminDisableUserCommand") + did("AdminDeleteUserCommand"), 0);
  // when the groups cannot be read, nothing is changed
  groupsDown = true;
  await assert.rejects(() => acc.accountDisable({ id: "u-ada" }, me));
  await assert.rejects(() => acc.accountRemove({ id: "u-ada", confirm: "ada@example.com" }, me));
  groupsDown = false;
  assert.equal(did("AdminDisableUserCommand") + did("AdminDeleteUserCommand"), 0);
  assert.ok(users.has("u-ada") && users.has("u-owner"));
});

test("disable and enable an ordinary account; unknown ones are refused with 400", async () => {
  assert.equal(read(await acc.accountDisable({ id: "u-ada" }, me)).status, 200);
  assert.equal(users.get("u-ada").Enabled, false);
  assert.equal(marks.get("USER#u-ada").shut, true, "tools and keys of a switched-off account stop too");
  assert.equal(read(await acc.accountEnable({ id: "u-ada" }, me)).status, 200);
  assert.equal(users.get("u-ada").Enabled, true);
  assert.equal(marks.get("USER#u-ada").shut, false);
  for (const id of ["nobody", "", "has space", 7, undefined, "x".repeat(200)]) for (const fn of [acc.accountDisable, acc.accountEnable, acc.accountRemove])
    assert.deepEqual([read(await fn({ id }, me)).status, read(await fn({ id }, me)).error], [400, "Unknown account."]);
});

test("removing needs the address typed again", async () => {
  assert.match(read(await acc.accountRemove({ id: "u-bob" }, me)).error, /Type the account's address/);
  assert.match(read(await acc.accountRemove({ id: "u-bob", confirm: "ada@example.com" }, me)).error, /Type the account's address/);
  assert.ok(users.has("u-bob"));
  assert.equal(read(await acc.accountRemove({ id: "u-bob", confirm: " Bob@Example.com " }, me)).status, 200);
  assert.ok(!users.has("u-bob"));
  assert.equal(marks.get("USER#u-bob").shut, true);
});

test("an invitation makes the account and lets the sign-in service send the password", async () => {
  assert.equal(read(await acc.accountInvite({ email: "not an address" })).status, 400);
  assert.match(read(await acc.accountInvite({ email: "ada@example.com" })).error, /already has an account/);
  assert.equal(read(await acc.accountInvite({ email: " New.Person@Example.com " })).status, 200);
  const made = sent.filter((c) => c.name === "AdminCreateUserCommand").at(-1);
  assert.deepEqual([made.Username, made.DesiredDeliveryMediums, made.UserAttributes.map((a) => `${a.Name}=${a.Value}`).join()], ["new.person@example.com", ["EMAIL"], "email=new.person@example.com,email_verified=true"]);
  assert.ok(!("TemporaryPassword" in made) && !("MessageAction" in made), "the password is made and sent by the sign-in service, never here");
  assert.equal(read(await acc.accountInvite({ email: "new.person@example.com", again: true })).status, 200);
  assert.equal(sent.at(-1).MessageAction, "RESEND");
  assert.match(read(await acc.accountInvite({ email: "admin@example.com", again: true })).error, /already signed in/);
  assert.equal(read(await acc.accountInvite({ email: "ghost@example.com", again: true })).status, 400);
});

test("the role may do exactly what this file does, in our pool only", async () => {
  const { readFileSync } = await import("node:fs");
  const policy = JSON.parse(readFileSync(new URL("../../../infra/admin-api-role-policy.json", import.meta.url), "utf8"));
  const st = policy.Statement.find((s) => s.Sid === "AccountsInOurPoolOnly");
  assert.equal(st.Resource, "arn:aws:cognito-idp:ap-south-1:424052746059:userpool/ap-south-1_UdlcFcDxy");
  const used = [...readFileSync(new URL("../src/accounts.mjs", import.meta.url), "utf8").matchAll(/new (\w+)Command\(/g)].map((m) => m[1]).filter((n) => n !== "Put").map((n) => `cognito-idp:${n}`);
  assert.deepEqual([...st.Action].sort(), [...new Set(used)].sort());
  assert.ok(policy.Statement.find((s) => s.Sid === "SupportInbox").Action.includes("dynamodb:PutItem"), "the mark on a switched-off account");
  assert.ok(policy.Statement.find((s) => s.Sid === "ReadOnlyNumbers").Action.includes("cloudwatch:ListMetrics"));
});
