// Who may join, and one person one account.
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeCheck } from "../index.mjs";

const user = (Username, email, UserStatus = "CONFIRMED", verified = "true", Enabled = true) => ({ Username, UserStatus, Enabled, Attributes: [{ Name: "email", Value: email }, { Name: "email_verified", Value: verified }] });
const google = (email = "Ada@Example.com", more = {}) => ({ triggerSource: "PreSignUp_ExternalProvider", userPoolId: "p", userName: "google_1122", request: { userAttributes: { email, email_verified: "true", ...more } } });
const typed = (email) => ({ triggerSource: "PreSignUp_SignUp", userPoolId: "p", userName: "x", request: { userAttributes: { email } } });
const make = (users, join = "closed") => { const links = [], asked = []; return { links, asked, check: makeCheck({ join: () => join, sdk: { find: async (_, e) => { asked.push(e); return users; }, link: async (...a) => { links.push(a); } } }) }; };

test("somebody who was invited and comes with Google gets their own account, not a second one", async () => {
  for (const status of ["CONFIRMED", "FORCE_CHANGE_PASSWORD"]) {
    const m = make([user("u1", "ada@example.com", status)]);
    await assert.rejects(m.check(google()), { message: "FMW_LINKED" });
    assert.deepEqual([m.links, m.asked], [[["p", "u1", "1122"]], ["ada@example.com"]]);
  }
});
test("an account whose address was never proven is not joined: its password may be somebody else's", async () => {
  for (const u of [user("u1", "ada@example.com", "UNCONFIRMED", "false"), user("u1", "ada@example.com", "CONFIRMED", "false"), user("u1", "ada@example.com", "CONFIRMED", "true", false)]) {
    const m = make([u]); await assert.rejects(m.check(google()), { message: "FMW_NOT_YET" }); assert.equal(m.links.length, 0);
  }
});
test("closed means closed, open means open, and an invitation always works", async () => {
  await assert.rejects(make([]).check(google()), { message: "FMW_NOT_YET" });
  await assert.rejects(make([]).check(typed("new@example.com")), { message: "FMW_NOT_YET" });
  await assert.rejects(make([], undefined).check(google()), { message: "FMW_NOT_YET" }, "without a setting it is closed");
  const e = google(); assert.equal(await make([], "open").check(e), e);
  const t = typed("new@example.com"); assert.equal(await make([], "open").check(t), t);
  const a = { triggerSource: "PreSignUp_AdminCreateUser", userPoolId: "p", request: {} }; assert.equal(await make([]).check(a), a);
});
test("odd addresses, an address Google has not checked, and an account made with Google", async () => {
  for (const e of ['a" or email ^= "@example.com', "a\\@example.com", "*@example.com", "", "a@b"]) { const m = make([], "open"); await assert.rejects(m.check(google(e)), { message: "FMW_NOT_YET" }); assert.equal(m.asked.length, 0); }
  await assert.rejects(make([], "open").check(google("ada@example.com", { email_verified: "false" })), { message: "FMW_NOT_YET" });
  await assert.rejects(make([user("google_1", "ada@example.com", "EXTERNAL_PROVIDER")], "open").check(typed("ada@example.com")), { message: "FMW_USE_GOOGLE" });
});
