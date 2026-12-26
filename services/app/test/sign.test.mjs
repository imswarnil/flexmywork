// Signed addresses made by hand (sign.mjs), checked against the example AWS publishes, and the bucket's
// addresses (bucket.mjs): what each one names and what it makes the request carry.
import { test } from "node:test";
import assert from "node:assert/strict";
import { presign, enc } from "../src/sign.mjs";
import { makeFiles } from "../src/bucket.mjs";

// The example in the S3 documentation ("Authenticating Requests: Using Query Parameters"), split so scanners stay quiet.
const DOCS = { accessKeyId: "AKIA" + "IOSFODNN7EXAMPLE", secretAccessKey: "wJalrXUtnFEMI/K7MDENG/" + "bPxRfiCYEXAMPLEKEY" };
const at = new Date("2013-05-24T00:00:00Z");

test("the address AWS documents is the address we make", () => {
  const url = presign({ method: "GET", host: "examplebucket.s3.amazonaws.com", path: "/test.txt", region: "us-east-1", credentials: DOCS, expires: 86400, now: at });
  assert.equal(url, "https://examplebucket.s3.amazonaws.com/test.txt?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=" + DOCS.accessKeyId
    + "%2F20130524%2Fus-east-1%2Fs3%2Faws4_request&X-Amz-Date=20130524T000000Z&X-Amz-Expires=86400&X-Amz-SignedHeaders=host&X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404");
});

test("anything signed changes the signature: the method, the object, the headers, the query, the sign-in", () => {
  const base = { method: "GET", host: "b.s3.ap-south-1.amazonaws.com", path: "/users/a/x.png", region: "ap-south-1", credentials: DOCS, expires: 300, now: at };
  const sig = (more) => new URL(presign({ ...base, ...more })).searchParams.get("X-Amz-Signature");
  const seen = new Set([sig({}), sig({ method: "PUT" }), sig({ path: "/users/b/x.png" }), sig({ headers: { "content-length": "10" } }), sig({ headers: { "content-length": "11" } }),
    sig({ headers: { "content-length": "10", "content-type": "image/png" } }), sig({ query: { "response-content-type": "image/png" } }), sig({ expires: 60 }),
    sig({ credentials: { ...DOCS, sessionToken: "t" } }), sig({ credentials: { ...DOCS, secretAccessKey: "other" } })]);
  assert.equal(seen.size, 10);
  assert.match(sig({}), /^[0-9a-f]{64}$/);
  const u = new URL(presign({ ...base, headers: { "Content-Type": "image/png", "content-length": "10" }, credentials: { ...DOCS, sessionToken: "a/b+c=" } }));
  assert.equal(u.searchParams.get("X-Amz-SignedHeaders"), "content-length;content-type;host", "lower case, in order");
  assert.equal(u.searchParams.get("X-Amz-Security-Token"), "a/b+c=", "the session's token travels with it");
  assert.equal(enc("a b/c*(d)'!~"), "a%20b%2Fc%2A%28d%29%27%21~");
});

test("a person's addresses name only their own folder, and an upload is held to its type and length", () => {
  const ADA = "11111111-aaaa-4aaa-8aaa-111111111111";
  const files = makeFiles({ sub: ADA, bucket: "bkt", region: "ap-south-1", credentials: { ...DOCS, sessionToken: "t" }, send: async () => { throw new Error("not called"); } });
  const f = { kind: "document", id: "20261225T101500123Z-1a2b3c4d5e6f", ext: "pdf", type: "application/pdf", size: 1234, name: "Offer (final) é.pdf" };
  const put = new URL(files.putUrl(f)), get = new URL(files.getUrl(f));
  for (const u of [put, get]) {
    assert.equal(u.origin + u.pathname, `https://bkt.s3.ap-south-1.amazonaws.com/users/${ADA}/document/${f.id}.pdf`);
    assert.equal(u.searchParams.get("X-Amz-Expires"), "300");
  }
  assert.equal(put.searchParams.get("X-Amz-SignedHeaders"), "content-length;content-type;host");
  assert.equal(get.searchParams.get("response-content-type"), "application/pdf");
  assert.equal(get.searchParams.get("response-content-disposition"), "attachment; filename*=UTF-8''Offer%20%28final%29%20%C3%A9.pdf", "a document downloads under its name");
  assert.match(new URL(files.getUrl({ ...f, kind: "avatar", ext: "png", type: "image/png" })).searchParams.get("response-content-disposition"), /^inline;/);
  assert.throws(() => files.getUrl({ ...f, id: "../../users/other/x" }), "an id that is not one of ours never becomes an address");
  assert.throws(() => files.putUrl({ ...f, kind: "elsewhere" }));
});
