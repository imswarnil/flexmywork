// Signing in from our own form, against a made-up pool that does its half of the password exchange as the real one does (SRP-6a, RFC 5054,
// with the pool's own way of padding and making the key). If our half were wrong in a single digit, the two keys would differ.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, createHmac, getDiffieHellman, randomBytes } from "node:crypto";
import { passwordNeeds, pool, SignInError, stamp } from "../src/lib/cognito.ts";

const big = (h) => BigInt(`0x${h}`), N = big(getDiffieHellman("modp15").getPrime("hex")), g = 2n;
const pow = (b, e) => { let r = 1n; b %= N; for (; e; e >>= 1n) { if (e & 1n) r = r * b % N; b = b * b % N; } return r; };
const pad = (n) => { let h = n.toString(16); if (h.length % 2) h = "0" + h; return Buffer.from(/^[89a-f]/.test(h) ? "00" + h : h, "hex"); };
const sha = (...b) => createHash("sha256").update(Buffer.concat(b)).digest(), mac = (k, ...b) => createHmac("sha256", k).update(Buffer.concat(b)).digest();
const POOL = { region: "ap-south-1", poolId: "ap-south-1_TestPool1", clientId: "client" }, USER = "0f0f-ada", PASSWORD = "Correct Horse 42 ü";

function fakePool({ password = PASSWORD, first = false } = {}) {
  const salt = big(randomBytes(16).toString("hex")), x = big(sha(pad(salt), sha(Buffer.from(`TestPool1${USER}:${password}`))).toString("hex")), v = pow(g, x);
  const k = big(sha(pad(N), pad(g)).toString("hex")), state = { codes: [], calls: [], sessions: 0, refresh: "r1" }; let open = null;
  const err = (type, message = "") => ({ ok: false, json: async () => ({ __type: `com.amazon#${type}`, message }) }), ok = (o) => ({ ok: true, json: async () => o });
  const askCode = () => { state.codes.push(String(100000 + state.codes.length)); state.session = `s${++state.sessions}`; return ok({ ChallengeName: "EMAIL_OTP", Session: state.session, ChallengeParameters: { CODE_DELIVERY_DESTINATION: "a***@e***" } }); };
  const send = async (url, init) => {
    const what = init.headers["X-Amz-Target"].split(".")[1], b = JSON.parse(init.body); state.calls.push([what, init.body]);
    assert.equal(url, "https://cognito-idp.ap-south-1.amazonaws.com/"); assert.equal(b.ClientId, "client");
    if (what === "InitiateAuth" && b.AuthFlow === "REFRESH_TOKEN_AUTH") return b.AuthParameters.REFRESH_TOKEN === state.refresh ? ok({ AuthenticationResult: { IdToken: "id2" } }) : err("NotAuthorizedException", "Refresh Token has expired");
    if (what === "InitiateAuth") { const secret = big(randomBytes(32).toString("hex")), A = big(b.AuthParameters.SRP_A), B = (k * v + pow(g, secret)) % N; open = { A, B, secret, block: randomBytes(64) };
      assert.equal(b.AuthParameters.USERNAME, "ada@example.com");
      return ok({ ChallengeName: "PASSWORD_VERIFIER", ChallengeParameters: { USER_ID_FOR_SRP: USER, SRP_B: B.toString(16), SALT: salt.toString(16), SECRET_BLOCK: open.block.toString("base64") } }); }
    if (what === "RevokeToken") { state.refresh = ""; return ok({}); }
    const r = b.ChallengeResponses;
    if (b.ChallengeName === "PASSWORD_VERIFIER") {
      const u = big(sha(pad(open.A), pad(open.B)).toString("hex")), S = pow(open.A * pow(v, u), open.secret), key = mac(mac(pad(u), pad(S)), Buffer.from("Caldera Derived Key"), Buffer.from([1])).subarray(0, 16);
      if (mac(key, Buffer.from(`TestPool1${USER}`), open.block, Buffer.from(r.TIMESTAMP)).toString("base64") !== r.PASSWORD_CLAIM_SIGNATURE) return err("NotAuthorizedException", "Incorrect username or password.");
      return first ? ok({ ChallengeName: "NEW_PASSWORD_REQUIRED", Session: "np" }) : askCode();
    }
    if (b.ChallengeName === "NEW_PASSWORD_REQUIRED") return r.NEW_PASSWORD.length < 12 ? err("InvalidPasswordException") : askCode();
    if (b.Session !== state.session) return err("NotAuthorizedException", "Invalid session for the user, session is expired.");
    return r.EMAIL_OTP_CODE === state.codes.at(-1) ? ok({ AuthenticationResult: { IdToken: "id1", RefreshToken: "r1" } }) : err("CodeMismatchException");
  };
  return { send, state };
}

test("the right password gets a code, and the code signs in; the password itself is never sent", async () => {
  for (let i = 0; i < 4; i++) {   // the padding differs with the numbers drawn
    const f = fakePool(), step = await pool({ ...POOL, send: f.send }).begin(" Ada@Example.com ", PASSWORD);
    assert.deepEqual([step.at, step.to], ["code", "a***@e***"]);
    await assert.rejects(step.enter("000000"), (e) => e instanceof SignInError && e.kind === "code");
    assert.deepEqual(await step.enter(` ${f.state.codes[0].slice(0, 3)} ${f.state.codes[0].slice(3)} `), { at: "done", tokens: { id: "id1", refresh: "r1" } });
    assert.ok(!f.state.calls.some(([, body]) => body.includes("Horse")));
  }
});
test("sending the code again makes a new one, and the old one stops working", async () => {
  const f = fakePool(), p = pool({ ...POOL, send: f.send }), one = await p.begin("ada@example.com", PASSWORD), two = await p.begin("ada@example.com", PASSWORD);
  assert.equal(f.state.codes.length, 2);
  await assert.rejects(one.enter(f.state.codes[0]), (e) => e.kind === "expired");
  assert.equal((await two.enter(f.state.codes[1])).at, "done");
});
test("a wrong password, a first password, no connection, and renewing", async () => {
  const f = fakePool(), p = pool({ ...POOL, send: f.send });
  await assert.rejects(p.begin("ada@example.com", "wrong"), (e) => e.kind === "password" && /do not go together/.test(e.message));
  const n = fakePool({ first: true }), step = await pool({ ...POOL, send: n.send }).begin("ada@example.com", PASSWORD);
  assert.equal(step.at, "new-password");
  await assert.rejects(step.choose("short"), (e) => e.kind === "weak");
  assert.equal((await step.choose("A new long one 1")).at, "code");
  await assert.rejects(pool({ ...POOL, send: async () => { throw new TypeError("net"); } }).begin("a@b.co", "x"), /could not reach/);
  assert.equal(await p.renew("r1"), "id2");
  await p.end("r1"); assert.equal(await p.renew("r1"), null, "over, so the person signs in again");
  await assert.rejects(pool({ ...POOL, send: async () => { throw new TypeError("net"); } }).renew("r1"), /could not reach/);
});
test("small things: the time as the pool reads it, and what a password still needs", () => {
  assert.equal(stamp(new Date(Date.UTC(2027, 2, 2, 9, 5, 7))), "Tue Mar 2 09:05:07 UTC 2027");
  assert.deepEqual([passwordNeeds("abc"), passwordNeeds("Abcdefghijk1")], [["12 characters", "a capital letter", "a number"], []]);
});
