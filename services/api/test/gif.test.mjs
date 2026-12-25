import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanGif } from "../src/gif.mjs";
import { renderWelcomeEmail } from "../src/emails/welcome.mjs";
import { esc } from "../src/emails/layout.mjs";

test("no GIF is fine", () => { assert.equal(cleanGif(""), ""); assert.equal(cleanGif(undefined), ""); });
test("GIPHY and Tenor media files are kept, query dropped", () => {
  assert.equal(cleanGif("https://media.giphy.com/media/abc123DEF45/giphy.gif?cid=1&rid=x"), "https://media.giphy.com/media/abc123DEF45/giphy.gif");
  assert.equal(cleanGif("https://media1.giphy.com/media/v1.Y2lkPTc5/abc123DEF45/giphy.webp"), "https://media1.giphy.com/media/v1.Y2lkPTc5/abc123DEF45/giphy.webp");
  assert.equal(cleanGif("https://media.tenor.com/AbC-12_x/happy-dance.gif"), "https://media.tenor.com/AbC-12_x/happy-dance.gif");
});
test("a GIPHY page link becomes its media file", () => {
  assert.equal(cleanGif("https://giphy.com/gifs/office-happy-dance-abc123DEF45"), "https://media.giphy.com/media/abc123DEF45/giphy.gif");
});
test("everything else is refused", () => {
  for (const bad of [
    "http://media.giphy.com/media/abc123DEF45/giphy.gif", "https://evil.example/a.gif", "https://media.giphy.com.evil.example/a.gif",
    "https://user:pw@media.giphy.com/media/a/giphy.gif", "https://media.giphy.com/media/a/giphy.svg",
    "javascript:alert(1)", "data:image/gif;base64,AAAA", "not a link", "https://media.giphy.com/media/a/giphy.gif\"onerror=\"x", "https://tenor.com/view/some-gif-123",
    "https://media.giphy.com:8443/media/a/giphy.gif", "x".repeat(400),
  ]) assert.equal(cleanGif(bad), null, bad);
});
test("welcome email carries the unsubscribe link and escapes text", () => {
  const { html, text, subject } = renderWelcomeEmail({ unsubscribeUrl: "https://www.flexmywork.com/unsubscribe?e=a%40b.co&t=1" });
  assert.ok(subject.length > 5);
  assert.ok(html.includes("unsubscribe?e=a%40b.co&amp;t=1"));
  assert.ok(text.includes("or unsubscribe: https://www.flexmywork.com/unsubscribe?e=a%40b.co&t=1"));
  assert.equal(esc('<b a="1">'), "&lt;b a=&quot;1&quot;&gt;");
});
