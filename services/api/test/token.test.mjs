// The sign-in token check, with a key pair made here: no network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { readFileSync } from "node:fs";
import { checkToken, ISSUER, APP_CLIENT, ADMIN_CLIENT } from "../src/token.mjs";
import { VOTE_IDS } from "../src/board.mjs";

const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwks = [{ ...publicKey.export({ format: "jwk" }), kid: "k1", alg: "RS256", use: "sig" }];
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const make = (claims, { key = privateKey, alg = "RS256" } = {}) => {
  const body = `${b64({ alg, kid: "k1" })}.${b64({ iss: ISSUER, token_use: "id", aud: APP_CLIENT, sub: "abc", exp: Math.floor(Date.now() / 1000) + 600, ...claims })}`;
  return `${body}.${sign("RSA-SHA256", Buffer.from(body), key).toString("base64url")}`;
};
const ok = (t, clients = [APP_CLIENT]) => checkToken(t, { clients, jwks });

test("a good token is accepted and everything else is refused", async () => {
  assert.equal((await ok(make({}))).sub, "abc");
  assert.equal(await ok(make({ exp: Math.floor(Date.now() / 1000) - 5 })), null, "expired");
  assert.equal(await ok(make({ iss: "https://example.com/pool" })), null, "another issuer");
  assert.equal(await ok(make({ token_use: "access" })), null, "not an id token");
  assert.equal(await ok(make({ aud: "someone-else" })), null, "made for another app");
  assert.equal(await ok(make({}), [ADMIN_CLIENT]), null, "an app token does not open the admin API");
  assert.equal(await ok(make({}, { key: generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey })), null, "signed by someone else");
  const t = make({});
  assert.equal(await ok(t.slice(0, t.lastIndexOf(".")) + "."), null, "no signature");
  assert.equal(await ok(`${b64({ alg: "none", kid: "k1" })}.${t.split(".")[1]}.`), null, "alg none");
  assert.equal(await ok("x"), null);
  assert.equal(await ok(undefined), null);
});

test("the cards people can vote on are the cards on the roadmap", () => {
  const board = readFileSync(new URL("../../../apps/web/src/data/board.ts", import.meta.url), "utf8");
  const ids = [...board.split("export const shipped")[0].matchAll(/\{ id: '([a-z0-9-]+)'/g)].map((m) => m[1]);
  assert.deepEqual([...ids].sort(), [...VOTE_IDS].sort());
});
