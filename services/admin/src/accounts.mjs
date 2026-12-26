// Accounts: the people who can sign in, read from the sign-in service (the Cognito user pool).
// The token and group are checked in handler.mjs before any of these run. Sign-up is closed, so an
// invitation from here is how a person gets in: the sign-in service emails them a temporary password.
// Addresses are returned to the signed-in owner only and are never written to the log.
// The sign-in service does not say when a person last signed in, so that is not shown.
import {
  CognitoIdentityProviderClient, ListUsersCommand, ListGroupsCommand, ListUsersInGroupCommand, AdminGetUserCommand, AdminListGroupsForUserCommand,
  AdminCreateUserCommand, AdminDisableUserCommand, AdminEnableUserCommand, AdminDeleteUserCommand,
} from "@aws-sdk/client-cognito-identity-provider";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand } from "@aws-sdk/lib-dynamodb";
import { SUPPORT_TABLE } from "./kit.mjs";

const POOL = process.env.POOL_ID || "ap-south-1_UdlcFcDxy";
const MAX_ACCOUNTS = 600, MAX_GROUPS = 20;   // ten pages of sixty; past that the page says there are more
const PROTECTED = "owner";
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

const pool = new CognitoIdentityProviderClient({});
const table = DynamoDBDocumentClient.from(new DynamoDBClient({}));
/**
 * A person's connected tools and API keys do not ask the sign-in service, so switching the account off leaves this mark for the
 * app API (services/app/src/grants.mjs). While `shut` none of them work, and what was made before `at` never works again.
 */
async function mark(a, shut) {
  if (!a.sub) throw new Error("account without a sub");
  await table.send(new PutCommand({ TableName: SUPPORT_TABLE, Item: { pk: `USER#${a.sub}`, sk: "SHUT", shut, at: new Date().toISOString() } }));
}
const json = (statusCode, obj) => ({ statusCode, headers: { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" }, body: JSON.stringify(obj) });
const bad = (error) => json(400, { ok: false, error });
const attr = (u, name) => ((u.Attributes || u.UserAttributes || []).find((a) => a.Name === name) || {}).Value || "";
const iso = (d) => (d ? new Date(d).toISOString() : null);
// three states a person can read: they finished signing in once, they have not yet, or they are switched off
const status = (u) => (u.Enabled === false ? "disabled" : u.UserStatus === "CONFIRMED" ? "confirmed" : "waiting");

async function pages(make, pick, max) {
  const out = [];
  let token, more = false;
  do {
    const page = await pool.send(make(token));
    out.push(...(pick(page) || []));
    token = page.PaginationToken || page.NextToken;
    if (out.length >= max) { more = !!token; break; }
  } while (token);
  return { items: out.slice(0, max), more };
}

/** Everyone who can sign in, newest first, with the groups they are in. */
export async function accountRows() {
  const [users, groups] = await Promise.all([
    pages((t) => new ListUsersCommand({ UserPoolId: POOL, Limit: 60, PaginationToken: t }), (p) => p.Users, MAX_ACCOUNTS),
    pages((t) => new ListGroupsCommand({ UserPoolId: POOL, Limit: 60, NextToken: t }), (p) => p.Groups, MAX_GROUPS),
  ]);
  const inGroup = {};
  await Promise.all(groups.items.map(async (g) => {
    const members = await pages((t) => new ListUsersInGroupCommand({ UserPoolId: POOL, GroupName: g.GroupName, Limit: 60, NextToken: t }), (p) => p.Users, MAX_ACCOUNTS);
    for (const u of members.items) (inGroup[u.Username] ||= []).push(g.GroupName);
  }));
  const accounts = users.items.map((u) => ({ id: u.Username, sub: attr(u, "sub"), email: attr(u, "email"), status: status(u), created: iso(u.UserCreateDate), changed: iso(u.UserLastModifiedDate), groups: (inGroup[u.Username] || []).sort() }))
    .sort((a, b) => String(b.created).localeCompare(String(a.created)));
  return { accounts, more: users.more };
}
export async function accountList(who) {
  const { accounts, more } = await accountRows();
  // `you` and `locked` only save a wasted press: the rules themselves are checked again on every change
  return json(200, { ok: true, more, accounts: accounts.map(({ sub, ...a }) => ({ ...a, you: isSelf(who, { id: a.id, sub, email: a.email }), locked: a.groups.includes(PROTECTED) })) });
}

export const isSelf = (who, a) => !!who && ((!!a.sub && a.sub === who.sub) || a.id === who["cognito:username"] || (!!a.email && a.email.toLowerCase() === String(who.email || "").toLowerCase()));
const known = (id) => typeof id === "string" && /^\S{1,128}$/.test(id);
async function find(id) {
  if (!known(id)) return null;
  try { const u = await pool.send(new AdminGetUserCommand({ UserPoolId: POOL, Username: id })); return { id: u.Username, sub: attr(u, "sub"), email: attr(u, "email"), status: status(u), created: iso(u.UserCreateDate) }; }
  catch (err) { if (err?.name === "UserNotFoundException") return null; throw err; }
}
/** The account of one address with its groups, or null. A failure goes up: "could not ask" must not read as "has none". */
export async function byEmail(email) {
  const a = await find(email);
  if (!a?.id || a.email.toLowerCase() !== email) return null;
  const groups = (await pool.send(new AdminListGroupsForUserCommand({ UserPoolId: POOL, Username: a.id, Limit: 60 }))).Groups || [];
  return { ...a, groups: groups.map((g) => g.GroupName).sort() };
}
// Before an account is disabled or removed: never your own, never an owner's. If the groups cannot be
// read the error goes up and nothing is changed.
async function guarded(body, who, verb) {
  const a = await find(body.id);
  if (!a) return { no: bad("Unknown account.") };
  if (isSelf(who, a)) return { no: bad(`You cannot ${verb} your own account.`) };
  const groups = (await pool.send(new AdminListGroupsForUserCommand({ UserPoolId: POOL, Username: a.id, Limit: 60 }))).Groups || [];
  if (groups.some((g) => g.GroupName === PROTECTED)) return { no: bad(`An owner account cannot be ${verb === "disable" ? "disabled" : "removed"} from here.`) };
  return { a };
}

/** `again: true` sends the temporary password once more to a person who has not signed in yet. */
export async function accountInvite(body) {
  const email = String(body.email || "").trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 254) return bad("That does not look like an email address.");
  try {
    await pool.send(new AdminCreateUserCommand({
      UserPoolId: POOL, Username: email, DesiredDeliveryMediums: ["EMAIL"],
      ...(body.again === true ? { MessageAction: "RESEND" } : { UserAttributes: [{ Name: "email", Value: email }, { Name: "email_verified", Value: "true" }] }),
    }));
  } catch (err) {
    if (err?.name === "UsernameExistsException") return bad("That address already has an account.");
    if (err?.name === "UserNotFoundException") return bad("Unknown account.");
    if (err?.name === "UnsupportedUserStateException") return bad("This person has already signed in. They can use Forgot password on the sign-in page.");
    if (err?.name === "InvalidParameterException") return bad("The sign-in service did not accept that address.");
    throw err;
  }
  return json(200, { ok: true });
}
export async function accountDisable(body, who) {
  const { a, no } = await guarded(body, who, "disable");
  if (no) return no;
  await mark(a, true);   // first: if this fails nothing has changed and the owner sees an error
  await pool.send(new AdminDisableUserCommand({ UserPoolId: POOL, Username: a.id }));
  return json(200, { ok: true });
}
export async function accountEnable(body) {
  const a = await find(body.id);
  if (!a) return bad("Unknown account.");
  await pool.send(new AdminEnableUserCommand({ UserPoolId: POOL, Username: a.id }));
  await mark(a, false);
  return json(200, { ok: true });
}
// Removing is final. The address must be typed again, so one wrong press cannot do it.
export async function accountRemove(body, who) {
  const { a, no } = await guarded(body, who, "remove");
  if (no) return no;
  if (!a.email || String(body.confirm || "").trim().toLowerCase() !== a.email.toLowerCase()) return bad("Type the account's address to remove it.");
  await mark(a, true);
  await pool.send(new AdminDeleteUserCommand({ UserPoolId: POOL, Username: a.id }));
  return json(200, { ok: true });
}
