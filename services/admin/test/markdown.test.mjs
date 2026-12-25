// The console's block editor keeps Markdown: what goes in must come out the same. The part of it that
// reads and writes Markdown has no page in it, so it is checked here against the two readers on the server.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parse, serialize, runs, inline, words, minutes, unwrap, linkOk } from "../../../infra/admin/js/markdown.js";
import { mdPage } from "../src/blog.mjs";
import { mdEmail } from "../../api/src/emails/md.mjs";

const POST = `# A title that becomes a second-level heading

Most of us forget **half of what we did** within a month. *Really.*
A second line of the same paragraph, with [a link](https://flexmywork.com/blog) and \`code\`.

## One line a day
Text right under a heading, no empty line.

- It takes a minute
- It is **yours** alone
* a star bullet
  - an indented one

3. starts at three
4. goes on

1. A loose list

2. With space between

> A quote
> on two lines
After the quote.

![The work log on a phone](https://flexmywork.com/media/2027/01/log-ab12cd.png)
*Caption under the picture*

![alone](https://flexmywork.com/media/2027/01/alone.png)

---

\`\`\`js
const x = "## not a heading";

- not a list
\`\`\`

***

| a | table |
| - | ----- |
| the editor | has no block for |

Text with a stray * star and 2 * 3 * 4, an ![inline](https://flexmywork.com/media/x.png) picture.   

#### Small heading


Three empty lines above.
`;
const MAIL = `Hello.

## What is new
**One line a day.** That is *all* it takes, see [the site](https://flexmywork.com).

- Log
- Resume
1. First
2. Second

> not a quote in an email
---
\`not code in an email\`

![A screen](https://flexmywork.com/media/2027/01/screen.png)
*With a caption*
`;
const types = (md, kind) => parse(md, kind).map((b) => b.type).join(" ");
const loose = (blocks) => { for (const b of blocks) b.raw = null; return blocks; };   // as if every block had been changed

test("Markdown in, the same Markdown out, when nothing was changed", () => {
  for (const [md, kind] of [[POST, "blog"], [MAIL, "email"], ["", "blog"], ["\n\n", "blog"], ["one line", "email"], ["\n\nstarts late\n\n\n", "blog"], ["a\r\nb\r\n", "blog"], ["```\nnever closed", "blog"], ["   - deep\n\ttabbed", "blog"]])
    assert.equal(serialize(parse(md, kind)), md.replace(/\r\n?/g, "\n"), JSON.stringify(md.slice(0, 30)));
});

test("each kind of writing has the blocks its reader on the server knows", () => {
  assert.equal(types(POST, "blog"), "h p h p ul ul ul ul ol ol ol ol quote p pic pic hr code hr p p h p");
  assert.equal(types(MAIL, "email"), "p h p ul ul ol ol p pic");
  const [, , , , ul, , , deep, ol, , , , quote, , pic, alone, , code] = parse(POST, "blog");
  assert.deepEqual([ul.text, ul.mark, deep.indent, ol.mark, quote.text], ["It takes a minute", "-", "  ", "3.", "A quote\non two lines"]);
  assert.deepEqual([pic.alt, pic.url, pic.caption, alone.caption], ["The work log on a phone", "https://flexmywork.com/media/2027/01/log-ab12cd.png", "Caption under the picture", ""]);
  assert.deepEqual([code.lang, code.text], ["js", 'const x = "## not a heading";\n\n- not a list']);
  assert.equal(parse("![x](http://plain.example/x.png)", "blog")[0].type, "p", "only an https picture is a picture block");
});

test("changing one block leaves every other block as it was", () => {
  const blocks = parse(POST, "blog"), i = blocks.findIndex((b) => b.text === "It is **yours** alone");
  blocks[i].text = "It is yours"; blocks[i].raw = null;
  assert.equal(serialize(blocks), POST.replace("- It is **yours** alone", "- It is yours"));
});

test("a text written fresh reads the same again, and the servers show it the same", () => {
  for (const [md, kind, render] of [[POST, "blog", mdPage], [MAIL, "email", mdEmail]]) {
    const once = serialize(loose(parse(md, kind)));
    assert.equal(serialize(loose(parse(once, kind))), once, "stable");
    assert.equal(types(once, kind), types(md, kind));
    assert.equal(render(once), render(md), "the reader on the server sees no difference");
  }
});

test("blocks made in the editor come out as plain Markdown", () => {
  const made = [{ type: "h", level: 2, text: "Title" }, { type: "p", text: "One\ntwo" }, { type: "ul", text: "a" }, { type: "ul", text: "b" }, { type: "ol", text: "one" }, { type: "ol", text: "two" }, { type: "quote", text: "said\n\nso" },
    { type: "pic", url: "https://flexmywork.com/media/a.png", alt: "A [desk]", caption: "My *desk*" }, { type: "pic", url: "https://flexmywork.com/media/b.png", alt: "", caption: "" }, { type: "hr" }, { type: "code", lang: "js", text: "let a;" }, { type: "p", text: "End" }];
  assert.equal(serialize(made), "## Title\n\nOne\ntwo\n\n- a\n- b\n\n1. one\n2. two\n\n> said\n>\n> so\n\n![A  desk](https://flexmywork.com/media/a.png)\n*My  desk*\n\n![](https://flexmywork.com/media/b.png)\n\n---\n\n```js\nlet a;\n```\n\nEnd");
  assert.equal(types(serialize(made), "blog"), "h p ul ul ol ol quote pic pic hr code p");
});

test("inside a line: bold, italic, links and code, there and back", () => {
  const same = (s, kind = "blog") => assert.equal(inline(runs(s, kind)), s, s);
  for (const s of ["plain", "**bold** and *italic*", "***both***", "*a **b** c*", "[a link](https://flexmywork.com) and [**bold link**](/blog)", "**[x](#top)**".replace("**[x](#top)**", "[**x**](#top)"), "`code` and **`bold code`**",
    "a stray * star, 2 * 3 * 4, ** not bold **, [not a link](javascript:alert(1)), ![pic](https://flexmywork.com/media/x.png)", "**a***b*", "*a***b**", "snake_case_name and __init__"]) same(s);
  assert.deepEqual(runs("**bold** *it* `c` [l](https://a.b)"), [{ text: "bold", b: true }, { text: " " }, { text: "it", i: true }, { text: " " }, { text: "c", code: true }, { text: " " }, { text: "l", href: "https://a.b" }]);
  assert.deepEqual(runs("`c` [l](/x)", "email"), [{ text: "`c` [l](/x)" }], "an email has no code, and links only to the web or an address");
  assert.equal(inline([{ text: "word ", b: true }, { text: "next" }]), "**word** next", "a space at the edge moves outside the marks");
  assert.equal(inline([{ text: "a", b: true }, { text: "b", b: true, i: true }, { text: " " , i: true }, { text: "c", href: "/x", b: true }]), "**a*****b*** [**c**](/x)");
  assert.equal(inline([{ text: "  ", b: true }, { text: "", i: true }]), "  ", "nothing to mark");
  assert.deepEqual([linkOk("https://a.b"), linkOk("mailto:a@b.c"), linkOk("/blog"), linkOk("//evil.example"), linkOk("javascript:alert(1)"), linkOk("/blog", "email"), linkOk("http://a.b")], [true, true, true, false, false, false, false]);
});

test("words, minutes, and unwrapping a post that was wrapped at a line width", () => {
  assert.equal(words("## One two\n\n**three** [four](https://x.y) ![five six](https://x.y/z.png)\n\n```js\nseven\n```"), 7);
  assert.deepEqual([minutes(""), minutes("word ".repeat(660))], [1, 3]);
  const wrapped = "Think about yesterday. You probably worked\non five or six different things.\n\n- a list\n- stays\n\nA hard  \nbreak stays.\n\n| a | b |\n| c | d |\n";
  assert.equal(unwrap(wrapped), "Think about yesterday. You probably worked on five or six different things.\n\n- a list\n- stays\n\nA hard  \nbreak stays.\n\n| a | b |\n| c | d |\n");
  assert.equal(mdPage(unwrap(wrapped)), mdPage(wrapped));
});
