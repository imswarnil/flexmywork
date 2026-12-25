// The email that carries the sign-in code. Saving it sets every sign-in setting of the pool at once, so the
// test is about what is NOT lost: everything read is written back, and only the two fields change.
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeSignin, problem, preview, DEFAULT } from "../src/signin.mjs";

const POOL_NOW = () => ({ $metadata: { requestId: "x" }, MfaConfiguration: "ON", SmsMfaConfiguration: { SmsAuthenticationMessage: "Code {####}", SmsConfiguration: { SnsCallerArn: "arn:role", ExternalId: "ext" } },
  SoftwareTokenMfaConfiguration: { Enabled: false }, EmailMfaConfiguration: { Message: "Your Flexmywork sign-in code is {####}", Subject: "Your Flexmywork sign-in code" }, WebAuthnConfiguration: { RelyingPartyId: "flexmywork.com", UserVerification: "preferred" } });
function fake(now = POOL_NOW()) {
  const calls = [], sent = [];
  return { calls, sent, s: makeSignin({ client: { send: async (c) => { calls.push([c.constructor.name, c.input]); return c.constructor.name === "GetUserPoolMfaConfigCommand" ? now : {}; } }, mail: { send: async (c) => { sent.push(c.input); return {}; } } }) };
}
const out = async (p) => { const r = await p; return { status: r.statusCode, ...JSON.parse(r.body) }; };
const HTML = '<table><tr><td style="font-size:28px">{####}</td></tr></table>';

test("the page is told how the email is built", async () => {
  const d = await out(fake().s.signinRead());
  assert.deepEqual([d.subject, d.message, d.placeholder, d.isOriginal], [DEFAULT.subject, DEFAULT.message, "{####}", true]);
  assert.ok(d.html.includes("482913") && !d.html.includes("{####}"), "the preview shows a made-up code");
  assert.ok(preview("a <b> {####}").includes("<b>") && preview("1 < 2 {####}").includes("1 &lt; 2"), "plain text is shown as plain text");
});

test("saving writes every setting back as it was read, and changes only the subject and the message", async () => {
  const f = fake(), before = POOL_NOW();
  const d = await out(f.s.signinWrite({ subject: "Your code", message: HTML }));
  assert.equal(d.status, 200);
  assert.deepEqual(f.calls.map((c) => c[0]), ["GetUserPoolMfaConfigCommand", "SetUserPoolMfaConfigCommand"], "read first, then write");
  const wrote = f.calls[1][1];
  assert.deepEqual(wrote, { UserPoolId: wrote.UserPoolId, MfaConfiguration: before.MfaConfiguration, SmsMfaConfiguration: before.SmsMfaConfiguration, SoftwareTokenMfaConfiguration: before.SoftwareTokenMfaConfiguration,
    WebAuthnConfiguration: before.WebAuthnConfiguration, EmailMfaConfiguration: { Subject: "Your code", Message: HTML } });
  assert.ok(wrote.UserPoolId && !("$metadata" in wrote));
  assert.deepEqual([d.subject, d.message, d.isOriginal], ["Your code", HTML, false]);
});

test("a setting the pool does not have is not invented", async () => {
  const f = fake({ MfaConfiguration: "ON", EmailMfaConfiguration: { Message: "x {####}", Subject: "s" } });
  await f.s.signinWrite({ reset: true });
  assert.deepEqual(Object.keys(f.calls[1][1]).sort(), ["EmailMfaConfiguration", "MfaConfiguration", "UserPoolId"]);
  assert.deepEqual(f.calls[1][1].EmailMfaConfiguration, { Subject: DEFAULT.subject, Message: DEFAULT.message });
  const none = fake({ MfaConfiguration: "OFF" });
  assert.equal((await out(none.s.signinWrite({ subject: "s", message: "{####}" }))).status, 400);
  assert.equal(none.calls.length, 1, "nothing is written when the code is not sent by email");
});

test("an email nobody could sign in with is refused before anything is read or written", async () => {
  const f = fake();
  for (const [subject, message] of [["Code", "No code here"], ["Code", "{####} and {####}"], ["", "{####}"], ["Code", "<script>x</script>{####}"], ["Code", '<a href="javascript:x">{####}</a>'], ["Code", '<p onclick="x">{####}</p>'], ["Code", "x".repeat(20001) + "{####}"]])
    assert.equal((await out(f.s.signinWrite({ subject, message }))).status, 400, message.slice(0, 30));
  assert.equal(f.calls.length, 0);
  assert.equal(problem("Code", "Your code: {####}"), "");
});

test("a test goes to the person signed in only, with a made-up code", async () => {
  const f = fake();
  assert.equal((await out(f.s.signinTest({ subject: "Code", message: HTML }, {}))).status, 400);
  assert.equal((await out(f.s.signinTest({ subject: "Code", message: HTML, to: "ada@example.com" }, { email: "owner@example.com" }))).status, 200);
  assert.deepEqual(f.sent[0].Destination, { ToAddresses: ["owner@example.com"] });
  assert.ok(f.sent[0].Content.Simple.Body.Html.Data.includes("482913"));
  assert.equal(f.calls.length, 0, "a test changes nothing in the pool");
});
