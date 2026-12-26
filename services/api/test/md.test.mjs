// The words of an email, written as Markdown in the console's writer, become the HTML and the plain text
// that is sent. Mail apps only lay out tables reliably, so every block is a table; nothing typed is markup.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mdEmail, mdEmailParts, mdText, mdBody } from "../src/emails/md.mjs";
import { renderEmail } from "../src/emails/layout.mjs";
import { renderWelcomeEmail } from "../src/emails/welcome.mjs";

const M = "https://flexmywork.com/media/2027/01/";
const ALL = `Hello **you**.

## What is new

- One
- Two

![A screen](${M}screen.png)
*With a caption*

![Wide](${M}wide.png#wide)

![One](${M}one.png)
![Two](${M}two.png)
*Side by side*

> A quote.

> **Tip:** Write it down.

---

[The roadmap](https://flexmywork.com/roadmap)
*What comes next*

[**Open Flexmywork**](https://flexmywork.com)
`;

test("every block is there, and built from tables", () => {
  const html = mdEmail(ALL);
  for (const part of ["Hello <strong", "What is new", "screen.png", "With a caption", "wide.png", "one.png", "two.png", "Side by side", "A quote.", "Write it down.", "The roadmap", "What comes next", "Open Flexmywork"]) assert.ok(html.includes(part), part);
  assert.ok(!/<(figure|figcaption|aside|blockquote|section|hr)\b/.test(html), "no tag a mail app may drop");
  assert.ok((html.match(/<table role="presentation"/g) || []).length >= 7);
  assert.ok(!html.includes("#wide"), "the mark for a wide picture is not in its address");
  assert.ok(/<img[^>]+alt="A screen"[^>]+>/.test(html) || /<img[^>]+alt="A screen"/.test(html), "a picture says what it shows");
  assert.ok(/href="https:\/\/flexmywork\.com"[^>]*>Open Flexmywork<\/a>/.test(html), "the button is a link with words, so it works with pictures off");
});

test("a wide picture is its own piece, and the layout gives it its own row", () => {
  const parts = mdEmailParts(ALL), wide = parts.filter((p) => p.wide);
  assert.equal(wide.length, 1);
  assert.ok(wide[0].html.includes("wide.png") && /width="640"/.test(wide[0].html));
  assert.ok(parts.filter((p) => !p.wide).every((p) => !p.html.includes("wide.png")));
  const mail = renderEmail({ siteUrl: "https://flexmywork.com", subject: "S", preheader: "P", heading: "H", paragraphs: [], body: mdBody(ALL), footerNote: "F" });
  assert.ok(mail.html.indexOf("screen.png") < mail.html.indexOf("wide.png") && mail.html.indexOf("wide.png") < mail.html.indexOf("one.png"), "in the order it was written");
  assert.ok(mail.text.includes("Open Flexmywork") && mail.text.includes("https://flexmywork.com/roadmap") && !mail.text.includes("<"), "the plain text has the words and the links");
});

// Only the owner writes these words. What a visitor wrote is made plain before it is placed in an email (replyMail, in the admin API).
test("nothing typed becomes markup, and only https addresses become links or pictures", () => {
  const bad = `<script>alert(1)</script> & "quotes"

![x](http://plain.example/x.png)

![x](javascript:alert(1))

[**Go**](javascript:alert(1))

[**Go**](/relative)

[Card](javascript:alert(1))

[link](javascript:alert(1)) and [ok](https://flexmywork.com/"onmouseover="x)

> **Note:** <img src=x onerror=1>

![a"b<c](${M}ok.png)
*<b>cap</b>*`;
  const html = mdEmail(bad);
  assert.ok(!/<script|<img src=x|<b>cap|href="javascript|src="javascript|src="http:\/\/plain|"onmouseover="x/.test(html), html.match(/<script|<img src=x|<b>cap|href="javascript|src="javascript|src="http:\/\/plain|"onmouseover="x/)?.[0]);
  assert.ok(html.includes("&lt;script&gt;") && html.includes('alt="a&quot;b&lt;c"'));
});

test("an email with no words, and one with only plain words, still render", () => {
  assert.equal(mdEmail(""), "");
  assert.deepEqual(mdEmailParts("  \n\n "), []);
  assert.ok(mdEmail("One line.").startsWith("<p"));
  assert.equal(mdText("**Bold** and [a link](https://flexmywork.com)."), "Bold and a link (https://flexmywork.com).");
});

test("the welcome email takes words written in the writer, and keeps its own when there are none", () => {
  const base = { siteUrl: "https://flexmywork.com", unsubscribeUrl: "https://flexmywork.com/unsubscribe?e=x&t=y" };
  const first = renderWelcomeEmail(base), edited = renderWelcomeEmail({ ...base, edit: { body: "Hello from the **console**.\n\n> **Note:** One line a day." } });
  assert.ok(first.html.includes("Thank you for signing up") && !first.html.includes("Hello from the"));
  assert.ok(/Hello from the <strong[^>]*>console<\/strong>/.test(edited.html) && edited.html.includes("One line a day.") && !edited.html.includes("Thank you for signing up"));
  assert.ok(edited.text.includes("Hello from the console."));
  assert.equal(renderWelcomeEmail({ ...base, edit: { body: "   " } }).html, first.html, "empty words mean the original ones");
});
test("a list line that goes on in the next line stays one line of one list", () => {
  const html = mdEmail("1. One goes\n   on here.\n2. Two");
  assert.equal((html.match(/<ol/g) || []).length, 1);
  assert.match(html, /One goes on here\.<\/li>/);
});
