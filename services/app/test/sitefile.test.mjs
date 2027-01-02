// The site file: the look of a public page as a small text. It may come from a stranger, so most of this is files
// that mean harm: each has to be refused, or read as nothing but names we know.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { STYLES, THEMES, SITE_ORDER, SITE_ACCENTS, CHOICES, TOP, SECTION, COLUMNS, MAX, readSiteFile, checkDesign, writeSiteFile, contrast } from "../src/sitefile.mjs";

const lines = (r) => r.problems.map((p) => p.line);
const refused = (text, line, words, name = String(text).slice(0, 60)) => {
  const got = readSiteFile(text);
  assert.equal(got.look, null, `${name}: taken`);
  assert.ok(got.problems.length, name);
  if (line) assert.ok(lines(got).includes(line), `${name}: said line ${lines(got)}`);
  if (words) assert.match(got.problems.map((p) => p.text).join(" "), words, name);
  return got;
};
const FULL = { theme: "brutal", accent: "theme", font: "theme", order: ["projects", "about", "experience", "log", "skills", "education", "contact"],
  design: { variation: "mint", mode: "dark", headings: "book", text: "plex", size: "large", corners: "round", space: "roomy", width: "full", menu: "hide",
    colours: { accent: "#0a7d55", background: "#ffffff", text: "#101010" }, dark: { accent: "#7fe6cb", background: "#101418", text: "#f0f0f0" }, top: { layout: "split", picture: "round" },
    sections: { projects: { width: "wide", background: "contrast", title: "centre", columns: 2 }, about: { show: false }, education: { beside: true, columns: 2 }, skills: { beside: false } } } };

test("a file written by us reads back as the same look, in both ways of writing", () => {
  for (const json of [false, true]) {
    assert.deepEqual(readSiteFile(writeSiteFile(FULL, { json })), { look: FULL, problems: [], notes: [] }, json ? "json" : "yaml");
    for (const [theme, all] of Object.entries(STYLES)) for (const one of all) {
      const look = { theme, accent: "theme", font: "theme", order: SITE_ORDER, design: one === all[0] ? {} : { variation: one } };
      assert.deepEqual(readSiteFile(writeSiteFile(look, { json })).look, look, `${theme} ${one}`);
    }
  }
  for (const accent of SITE_ACCENTS) assert.equal(readSiteFile(writeSiteFile({ theme: "paper", accent, design: {} })).look.accent, accent);
  assert.ok(writeSiteFile(FULL).length < MAX.bytes / 2);
});
test("what is off on the page is off in its file", () => {
  assert.equal(readSiteFile(writeSiteFile({ theme: "ink", design: {} }, { off: ["log"] })).look.design.sections.log.show, false);
});
test("a short file is enough, and the usual ways of writing one work", () => {
  const got = readSiteFile("---\r\ntheme: Swiss # a comment\r\n\r\ncolours:\r\n    accent: '#ABC'\r\n    text: #223344\r\nsections:\r\n  skills:\r\n    columns: 3\r\n    show: Yes\r\n  about:\r\n");
  assert.deepEqual(got.problems, []);
  assert.deepEqual(got.look, { theme: "swiss", accent: "theme", font: "theme", order: ["skills", "about", "experience", "projects", "log", "education", "contact"], design: { colours: { accent: "#aabbcc", text: "#223344" }, sections: { skills: { columns: 3 } } } });
  assert.equal(readSiteFile("\uFEFFtheme: card\ntop:\n  layout: center").look.design.top.layout, "centre");
});
test("a mistake is named on its own line, all of them at once, and with what was meant", () => {
  const got = refused("theme: brutl\nmode: drak\nsections:\n  projects:\n    columns: 7\n    width: huge\n  hobbies:\n    show: maybe\ncolours:\n  accent: reddish\n");
  assert.deepEqual(lines(got), [1, 2, 5, 6, 7, 10]);
  assert.match(got.problems[0].text, /Did you mean "brutal"\?/);
  assert.match(got.problems[1].text, /Did you mean "dark"\?/);
  refused("theme: paper\nmode: dark\nmode: light", 3, /twice/);
  refused("theme: paper\ncolours:\n  accent: teal\n text: '#111111'", 4, /line up/);
  refused("theme: paper\ncolours:\n\taccent: teal", 3, /tab/);
  refused("mode: dark", 1, /which theme/);
  refused("theme: paper\nvariation: noir", 2, /variation/);
  refused('{\n "theme": "paper",\n "mode": "dark"\n "size": "large"\n}', 4, /comma/);
  refused("flexmywork: 2\ntheme: paper", 1, /version 1/);
});
test("a text that is hard to read is said, and stops nothing", () => {
  const got = readSiteFile('theme: paper\ncolours:\n  background: "#ffffff"\n  text: "#cccccc"');
  assert.ok(got.look);
  assert.deepEqual([got.notes.length, got.notes[0].line], [1, 4]);
  assert.equal(contrast("#000000", "#ffffff").toFixed(0), "21");
});

test("names that reach into an object do nothing", () => {
  for (const name of ["__proto__", "constructor", "prototype", "toString", "hasOwnProperty", "__defineGetter__"]) {
    refused(`theme: paper\n${name}:\n  polluted: yes`, 2, null, name);
    refused(`theme: paper\nsections:\n  ${name}:\n    show: no`, 3, null, name);
    refused(`theme: paper\nsections:\n  about:\n    ${name}: no`, 4, null, name);
    refused(`{"theme":"paper","${name}":{"polluted":true}}`, 1, null, name);
    refused(`theme: ${name}`, 1, null, name);
    refused(`theme: paper\nvariation: ${name}`, 2, null, name);
    refused(`theme: paper\nmode: ${name}`, 2, null, name);
    assert.ok(checkDesign(JSON.parse(`{"${name}":{"polluted":"yes"}}`)).problem, name);
    assert.ok(checkDesign(JSON.parse(`{"sections":{"${name}":{"show":false}}}`)).problem, name);
  }
  assert.equal({}.polluted, undefined);
  assert.equal(Object.prototype.show, undefined);
});
test("the parts of YAML that can grow, point or run are not read", () => {
  const bomb = `a: &a ["x","x","x","x"]\n${"bcdefgh".split("").map((c, i) => `${c}: &${c} [${Array(9).fill(`*${"abcdefgh"[i]}`).join(",")}]`).join("\n")}\ntheme: *h`;
  refused(bomb, 1);
  for (const v of ["*a", "&a paper", "!!js/function 'function(){}'", "!!python/object/apply:os.system [ls]", "|", ">", "{a: b}", "[a, b]", "%TAG", "`x`", "@x", "${x}", "{{x}}", "<% x %>", "$(ls)"]) refused(`theme: paper\nmode: ${v}`, 2, null, v);
  refused("theme: paper\n<<: *a", 2);
  refused("theme: paper\n? a\n: b", 2);
  refused("theme: paper\n- a", 2, /Lists/);
  refused("theme: paper\n---\ntheme: ink", 2);
  refused("%YAML 1.2\n---\ntheme: paper", 1);
});
test("nothing that is style, code or an address is a colour, a letter or a size", () => {
  const nasty = ["red;}body{display:none", "url(https://example.com/x)", "url(//example.com)", "expression(alert(1))", "javascript:alert(1)", "https://example.com", "var(--x)", "#12345", "#1234567", "#12345g", "rgb(0,0,0)", "red", "calc(1px)", "</style><script>alert(1)</script>",
    "#000000;background:url(x)", "\\23 000", "inherit", "../../secret", "Comic Sans, url(x)", "#\u0661\u0661\u0661\u0661\u0661\u0661", "\u202e#000000"];
  for (const v of nasty) {
    for (const [where, key] of [["colours", "accent"], ["colours", "background"], ["dark", "text"]]) {
      refused(`theme: paper\n${where}:\n  ${key}: ${v}`, 3, null, v);
      refused(`theme: paper\n${where}:\n  ${key}: "${v.replaceAll('"', "")}"`, 3, null, v);
      assert.ok(checkDesign({ [where]: { [key]: v } }).problem, v);
    }
    for (const key of ["headings", "text", "size", "corners", "width"]) { refused(`theme: paper\n${key}: ${v}`, 2, null, v); assert.ok(checkDesign({ [key]: v }).problem, v); }
  }
});
test("what is said about a mistake never carries markup back", () => {
  for (const p of refused('theme: "<img src=x onerror=alert(1)>"\nmode: "<b>x</b>"').problems) assert.doesNotMatch(p.text, /[<>=()]/);
});
test("a huge, deep or odd file is refused, and quickly", () => {
  const t = process.cpuUsage(), n = MAX.bytes - 40;   // the processor's time, not the clock's: a busy computer is not a slow check
  refused("x".repeat(5e6), 1, /too long/);
  refused(`theme: paper\n${"a:\n".repeat(400)}`, 1, /too many lines/);
  refused("{".repeat(8000), 1);
  refused(`${'{"sections":'.repeat(500)}1${"}".repeat(500)}`, 1, /deep/);
  refused(`theme: paper\nsections:\n${Array.from({ length: 60 }, (_, i) => `${" ".repeat(2 + i)}about:`).join("\n")}`, 0, /deep/);
  refused("[".repeat(n), 1); refused(`theme: paper\n${"- ".repeat(n / 2)}`, 2);
  refused("theme: paper\nmode: dark\u0000", 1, /plain text/);
  // long runs that make a careless pattern try everything
  for (const run of [" ", "a", "a ", "\"", "'", ":", "#", " #", "\u00a0", "a:"]) { const s = run.repeat(Math.floor(n / run.length)); for (const f of [s, `theme: paper\n${s}x`, `theme: paper\na${s}x`, `theme: paper\nmode: ${s}`, `theme: paper\nmode: a${s}!`, `{"theme":${s}x`, `{"theme":"${s}`]) readSiteFile(f); }
  const spent = process.cpuUsage(t), ms = Math.round((spent.user + spent.system) / 1000);
  assert.ok(ms < 4000, `took ${ms} ms of the processor`);
  for (const odd of [null, undefined, 7, {}, [], true, Symbol("x"), () => {}]) assert.equal(readSiteFile(odd).look, null);
  assert.equal(refused(Array.from({ length: 100 }, (_, i) => `nope-${"a".repeat(i % 20)}: x`).join("\n")).problems.length, MAX.problems);
});
test("whatever noise is thrown at it, only known words come out", () => {
  let seed = 7;
  const next = (n) => (seed = (seed * 48271) % 2147483647) % n, good = writeSiteFile(FULL), bits = ["&a", "*a", "!!", "{", "}", "[", "]", "\"", "'", ":", "\n", "  ", "\t", "#", "url(", "<", "__proto__", "-", "\\", "yes", "0", "\u0000"];
  const known = new Set([...THEMES, ...SITE_ORDER, ...SITE_ACCENTS, ...Object.values(STYLES).flat(), ...Object.values(CHOICES).flat(), ...Object.values(TOP).flat(), ...Object.values(SECTION).flat(), ...Object.keys(CHOICES), ...Object.keys(TOP), ...Object.keys(SECTION), "accent", "font", "order", "design", "variation", "colours", "dark", "background", "text", "top", "sections", "show", "columns", "beside", "theme"]);
  const walk = (v) => { if (typeof v === "string") assert.ok(known.has(v) || /^#[0-9a-f]{6}$/.test(v), v); else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === "object") for (const k of Object.keys(v)) { assert.ok(known.has(k), k); walk(v[k]); } else assert.ok(typeof v === "boolean" || (Number.isInteger(v) && v > 0 && v < 4), String(v)); };
  let taken = 0;
  for (let i = 0; i < 3000; i++) { let s = i % 2 ? good : writeSiteFile(FULL, { json: true }); for (let k = next(3); k >= 0; k--) { const at = next(s.length); s = s.slice(0, at) + bits[next(bits.length)] + s.slice(at + next(4)); } const got = readSiteFile(s); if (got.look) { taken++; walk(got.look); assert.equal(checkDesign(got.look.design, got.look.theme).problem, undefined); } }
  assert.ok(taken > 100, "some of it is only a changed comment");
});

test("the design the app sends is checked as strictly as a file", () => {
  assert.deepEqual(checkDesign(FULL.design, "brutal"), { design: FULL.design });
  assert.deepEqual(checkDesign({}, "paper"), { design: {} });
  assert.deepEqual(checkDesign({ variation: "warm", mode: "auto", size: "normal" }, "paper"), { design: {} }, "what the theme does anyway is not kept");
  for (const bad of [null, [], "x", 7, { variation: "noir" }, { x: 1 }, { theme: "ink" }, { colours: ["#000000"] }, { colours: { accent: "teal" } }, { colours: { accent: { a: 1 } } }, { sections: { projects: { columns: 4 } } }, { sections: { projects: { columns: 1.5 } } },
    { sections: { projects: { columns: -1 } } }, { sections: { projects: { html: "<b>" } } }, { sections: { about: { show: "maybe" } } }, { top: { layout: "url(x)" } }, { a: { b: { c: { d: {} } } } }, Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`k${i}`, 1]))]) assert.ok(checkDesign(bad, "paper").problem, JSON.stringify(bad));
  for (const part of SITE_ORDER) for (const n of [1, 2, 3, 4]) assert.equal(!checkDesign({ sections: { [part]: { columns: n } } }, "paper").problem, n <= (COLUMNS[part] || 0), `${part} ${n}`);
});
test("the page about the site file names every theme and every choice, and its example works", async () => {
  const doc = await readFile(new URL("../../../docs/site-file.md", import.meta.url), "utf8");
  for (const [t, all] of Object.entries(STYLES)) assert.ok(doc.includes(`| \`${t}\` | ${all.map((v) => `\`${v}\``).join(", ")} |`), t);
  for (const name of [...Object.values({ ...CHOICES, ...TOP, ...SECTION }).flat(), ...SITE_ORDER, ...SITE_ACCENTS]) assert.ok(doc.includes(`\`${name}\``), name);
  const got = readSiteFile(/```yaml\n([\s\S]*?)```/.exec(doc)[1]);
  assert.deepEqual([got.problems, got.look.order.slice(0, 5), got.look.design.sections.log.show], [[], ["projects", "about", "skills", "education", "log"], false]);
});
