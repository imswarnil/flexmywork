// The blocks of the writer, in an email (tables only) and on the site. The syntax is in ../API.md.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanTheme, renderEmail, THEME } from "../../api/src/emails/layout.mjs";
import { mdBody, mdText } from "../../api/src/emails/md.mjs";
import { mdPage } from "../src/blog.mjs";
const PIC = "https://flexmywork.com/media/a.png", b = (head, ...lines) => `:::${head}\n${lines.join("\n")}\n:::`;
const all = { title: b("title accent center", "It is open", "The first version"), video: b("video", "https://www.youtube.com/watch?v=aqz-KE-bpKQ", `![cover](${PIC})`, "How it looks"), cols: b("cols", "## Left", "Words", "---", "## Right", "- one"), card: b("card paper", "### One line", "Words, and **bold**"),
  button: b("button accent left", "[Open it](https://flexmywork.com)"), space: b("space large"), social: b("social center", "[LinkedIn](https://www.linkedin.com/company/example)", "[YouTube](https://www.youtube.com/@example)") };
const html = (md) => String(typeof mdBody(md) === "string" ? mdBody(md) : renderEmail({ subject: "x", heading: "", paragraphs: [], body: mdBody(md), siteUrl: "https://flexmywork.com" }).html);
const page = (md) => { const p = mdPage(md); return typeof p === "string" ? p : p.html; };

test("each block becomes tables in an email, with the words in the plain part", () => {
  for (const [k, md] of Object.entries(all)) { const h = html(md); assert.ok(!h.includes(":::"), k); assert.ok(!/<(div|section|figure|iframe|script|video)[^>]*(flex|grid)|<iframe|<script|<video/.test(h), k); if (k !== "space") assert.match(h, /<t[dr]/, k); }
  assert.match(html(all.video), /href="https:\/\/www\.youtube\.com\/watch\?v=aqz-KE-bpKQ"/); assert.match(html(all.button), /href="https:\/\/flexmywork\.com"/);
  const text = mdText(Object.values(all).join("\n\n")); for (const w of ["It is open", "How it looks", "Left", "Right", "One line", "Open it", "LinkedIn"]) assert.ok(text.includes(w), w); assert.ok(!text.includes(":::"));
});
test("and the agreed class names on the site", () => {
  for (const [k, re] of Object.entries({ title: /title-band[^"]*is-accent|is-accent[^"]*title-band/, video: /<figure class="video" data-video="aqz-KE-bpKQ"/, cols: /class="cols"><div/, card: /class="card/, button: /class="btn/, space: /class="space/, social: /class="social/ })) assert.match(page(all[k]), re, k);
  assert.match(page(`![a](${PIC}#wide)`), /fig-wide/); assert.match(page(`![a](${PIC}#full)`), /fig-full/); assert.match(page(`[![a](${PIC})](https://example.com)`), /<a [^>]*href="https:\/\/example\.com"[^>]*><img/); assert.match(page("> **Note:** words"), /callout/);
});
test("nothing typed in a block can become code or a bad address", () => {
  const evil = [b("title accent\" onclick=\"x", "<script>alert(1)</script>"), b("button", "[x](javascript:alert(1))"), b("video", "https://bad.example/watch?v=aqz-KE-bpKQ"), b("social", "[x](javascript:alert(1))", "<img src=x onerror=alert(1)>"), b("card", "![x](https://bad.example/t.png)", '"><b onload=x>')];
  for (const md of evil) for (const h of [html(md), page(md)]) assert.ok(!/<script|href="javascript|onclick="|<img src=x|<b onload/i.test(h), md);
  for (const md of evil) assert.ok(!page(md).includes('src="https://bad.example'), "the site shows our own pictures only");
});
test("a block that is not known, or never closed, shows its words", () => {
  for (const md of ["Before\n\n:::card\nWords here", b("odd", "Words here")]) for (const h of [html(md), page(md)]) assert.ok(h.includes("Words here"));
});
test("a theme takes only safe values, and without one an email is as designed", () => {
  assert.deepEqual(cleanTheme({ accent: "red", background: "url(x)", width: 9999, font: "constructor", header: "x" }), THEME);
  const mail = { subject: "x", heading: "Hi", paragraphs: ["Words"], siteUrl: "https://flexmywork.com", unsubscribeUrl: "https://flexmywork.com/unsubscribe" };
  assert.equal(renderEmail(mail).html, renderEmail({ ...mail, theme: THEME }).html);
  const bare = renderEmail({ ...mail, theme: { ...THEME, header: false, footer: false, width: 500 } }).html; assert.ok(bare.includes("/unsubscribe") && !bare.includes("Log it. Remember it.") && bare.includes("500"));
});
