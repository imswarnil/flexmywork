// How a public page looks, as data. One list of what may be chosen, and the SITE FILE: that whole choice as a
// small text a person can read, change, keep and hand to someone else (docs/site-file.md).
//
// It is data and nothing else. Every value is one of the names below, a whole number, yes or no, or a colour
// written as six hex digits. There is no place in it for a text, an address, a style rule or code, because a
// file may come from a stranger and strangers' browsers draw what comes out of it.
//
// Two ways to write it, read by two small readers here (no package):
//   - a strict part of YAML: names with a value, nested by spaces, and comments. No lists, anchors, tags,
//     references, blocks of text or one-line maps, so nothing in it can grow or point anywhere.
//   - the same as JSON.
// Both make a plain list of (name, value, line) and never an object with names from the file as its keys, so
// "__proto__" is only a word we do not know. Then one check goes over it, the same for a file, for the app and
// for the API (check.mjs). Plain functions, no imports: the app runs this same file.

/** Every theme with its variations. The first variation is the theme as it comes. The page's own file, apps/app/public/p/design.js, knows the same. */
export const STYLES = {
  paper: ["warm", "sage", "sky"], ink: ["ember", "violet", "forest"], mono: ["teal", "blue", "plum"], serif: ["claret", "navy", "moss"],
  bold: ["blue", "tomato", "pine"], grid: ["teal", "peach", "night"], side: ["violet", "sand", "navy"], poster: ["yellow", "coral", "mint"],
  brutal: ["sun", "bubblegum", "mint"], magazine: ["classic", "sand", "noir"], swiss: ["red", "blue", "black"], bento: ["candy", "slate", "clay"],
  terminal: ["green", "amber", "printout"], glass: ["dawn", "mint", "dusk"], studio: ["lime", "copper", "ice"], retro: ["desktop", "plum", "homepage"],
  newspaper: ["daily", "salmon", "evening"], play: ["crayon", "sorbet", "jungle"], atelier: ["ivory", "olive", "midnight"], gradient: ["sunset", "ocean", "grape"],
  blueprint: ["blue", "white", "carbon"], card: ["plain", "blush", "night"],
};
export const THEMES = Object.keys(STYLES);
export const SITE_ACCENTS = ["theme", "orange", "teal", "blue", "violet", "rose", "green", "gold"];
/** The parts of the page that can be put in another order. The top is always the top. */
export const SITE_ORDER = ["about", "experience", "projects", "log", "skills", "education", "contact"];
/** What each choice may be. The first one is what the theme does by itself, and is never written down. */
export const CHOICES = {
  mode: ["auto", "light", "dark"],
  headings: ["theme", "grotesk", "sans", "space", "serif", "book", "mono", "plex", "source", "lora"],
  text: ["theme", "grotesk", "sans", "space", "serif", "book", "mono", "plex", "source", "lora"],
  size: ["normal", "small", "large"],
  corners: ["theme", "square", "soft", "round"],
  space: ["normal", "tight", "roomy"],
  width: ["theme", "narrow", "normal", "wide", "full"],
  menu: ["show", "hide"],
};
export const TOP = { layout: ["theme", "left", "centre", "split", "cover", "compact"], picture: ["theme", "portrait", "square", "round", "wide"] };
export const SECTION = { width: ["normal", "wide", "full"], background: ["theme", "tint", "card", "accent", "contrast"], title: ["theme", "side", "above", "centre", "none"] };
/** How many columns a section may be in. A section that is not here has no columns. */
export const COLUMNS = { about: 3, experience: 2, projects: 3, log: 3, skills: 3, education: 2 };
const COLOURS = ["accent", "background", "text"];
export const MAX = { bytes: 8 * 1024, lines: 300, deep: 3, names: 200, problems: 20 };

// ---- Colours ----
const HEX = /^#[0-9a-f]{6}$/;
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const lum = (hex) => { const [r, g, b] = rgb(hex).map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** How well one colour reads on another: 1 is not at all, 4.5 is enough for small text, 21 is black on white. */
export function contrast(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }

// ---- The two readers. A map is { map: [{ name, line, value }] }, anything else { text, line }. ----
const stop = (line, text) => Object.assign(new Error(text), { line });
const NAME = /^[A-Za-z][A-Za-z-]{0,30}$/;

/** A value as it stands after "name:", without its quotes and its comment. */
function scalar(raw, line) {
  let m;
  if ((m = /^(["'])([^"'\\]{0,60})\1\s*(?:#.*)?$/.exec(raw))) return m[2].trim();
  // a bare #1a2b3c is a comment in YAML, but here it can only be a colour somebody forgot to put in quotes
  if ((m = /^(#[0-9A-Za-z]{1,12})\s*(?:\s#.*)?$/.exec(raw))) return m[1];
  const bare = raw.replace(/\s+#.*$/, "").trim();
  if (/^[A-Za-z0-9][A-Za-z0-9 .-]{0,59}$/.test(bare)) return bare;
  if (/^[[{]/.test(bare)) throw stop(line, "Lists and one-line groups are not used here. Put each setting on its own line.");
  if (/^[&*!|>%@`]/.test(bare)) throw stop(line, `A value cannot start with ${bare[0]} here. Use one of the plain names.`);
  throw stop(line, "We cannot read this value. Use a name, a number, yes or no, or a colour like \"#1a2b3c\".");
}
function readYaml(text) {
  const root = { map: [], line: 1 }, open = [{ indent: 0, node: root }], problems = [];
  let begun = false;
  text.split("\n").forEach((whole, i) => {
    const line = i + 1, raw = whole.replace(/\s+$/, "");
    if (!raw.trim() || /^\s*#/.test(raw)) return;
    if (raw === "---" && !begun) { begun = true; return; }
    begun = true;
    try {
      if (/^ *\t/.test(raw)) throw stop(line, "Use spaces at the start of a line, not a tab.");
      if (/^\s*-(\s|$)/.test(raw)) throw stop(line, "Lists are not used here. Write a name, a colon and a value.");
      const m = /^( *)(?:"([^"]*)"|'([^']*)'|([^\s:"'][^:]*?))\s*:(?:\s+(.*))?$/.exec(raw);
      if (!m) throw stop(line, "Write a name, a colon, a space and a value, like \"theme: paper\".");
      const indent = m[1].length, name = m[2] ?? m[3] ?? m[4];
      if (!NAME.test(name)) throw stop(line, "A setting's name is a plain word.");
      let at = open[open.length - 1];
      if (at.waiting && indent > at.indent) { at = { indent, node: at.waiting }; open.push(at); }
      else { at.waiting = null; while (open.length > 1 && indent < open[open.length - 1].indent) open.pop(); at = open[open.length - 1]; }
      if (indent !== at.indent) throw stop(line, "This line does not line up with the ones around it. Settings that belong together start at the same place.");
      if (open.length > MAX.deep) throw stop(line, "This is nested too deep.");
      at.waiting = null;
      const rest = (m[5] || "").trim();
      const value = !rest || (rest.startsWith("#") && !/^#[0-9A-Za-z]{1,12}(\s|$)/.test(rest)) ? { map: [], line, empty: true } : { text: scalar(rest, line), line };
      add(at.node, name, line, value);
      if (value.map) at.waiting = value;
    } catch (err) { if (!err.line) throw err; problems.push({ line: err.line, text: err.message }); }
  });
  return { root, problems };
}
function add(node, name, line, value) {
  if (node.map.some((e) => e.name === name)) throw stop(line, `"${name}" is here twice. Keep one.`);
  if (node.map.length >= MAX.names) throw stop(line, "There are too many settings here.");
  node.empty = false;
  node.map.push({ name, line, value });
}
function readJson(text) {
  let at = 0, line = 1;
  const space = () => { for (; at < text.length && " \n\t\r".includes(text[at]); at++) if (text[at] === "\n") line++; };
  const need = (c, words) => { space(); if (text[at] !== c) throw stop(line, words); at++; };
  const word = () => { const m = /^"([^"\\\u0000-\u001f]{0,60})"/.exec(text.slice(at, at + 64)); if (!m) throw stop(line, "Write a name or a value in double quotes, without a backslash."); at += m[0].length; return m[1].trim(); };
  function value(deep) {
    space();
    const here = line;
    if (text[at] === "{") {
      if (deep >= MAX.deep) throw stop(line, "This is nested too deep.");
      at++;
      const node = { map: [], line: here, empty: true };
      space();
      if (text[at] === "}") { at++; return node; }
      for (;;) {
        space();
        const nameLine = line, name = word();
        if (!NAME.test(name)) throw stop(nameLine, "A setting's name is a plain word.");
        need(":", "A colon is missing after the name.");
        add(node, name, nameLine, value(deep + 1));
        space();
        if (text[at] === ",") { at++; continue; }
        need("}", "A comma or a closing bracket is missing here.");
        return node;
      }
    }
    if (text[at] === "\"") return { text: word(), line: here };
    if (text[at] === "[") throw stop(line, "Lists are not used here.");
    const m = /^(?:true|false|null|\d{1,3}(?![\d.eE]))/.exec(text.slice(at, at + 8));
    if (!m || m[0] === "null") throw stop(line, "We cannot read this value. Use a name in quotes, a number, or true or false.");
    at += m[0].length;
    return { text: m[0], line: here };
  }
  try {
    const root = value(0);
    space();
    if (at < text.length) throw stop(line, "There is something after the last bracket.");
    return { root, problems: [] };
  } catch (err) { if (!err.line) throw err; return { root: { map: [], line: 1 }, problems: [{ line: err.line, text: err.message }] }; }
}
/** An object that came as JSON (the app's, or whatever was sent to the API) as the same tree. Only its own names, and only plain values. */
function treeOf(value, deep = 0) {
  if (typeof value === "string") return { text: value.length > 60 ? "?" : value, line: 0 };
  if (typeof value === "number" || typeof value === "boolean") return { text: String(value), line: 0 };
  if (!value || typeof value !== "object" || Array.isArray(value) || deep >= MAX.deep) throw stop(0, "The look of the page: names and plain values only.");
  const names = Object.keys(value);
  if (names.length > 40) throw stop(0, "There are too many settings here.");
  return { map: names.map((name) => ({ name, line: 0, value: treeOf(value[name], deep + 1) })), line: 0, empty: !names.length };
}

// ---- The one check ----
/** The nearest known name, for "did you mean". */
function near(word, names) {
  const w = word.toLowerCase().slice(0, 30), far = (a, b) => {
    let row = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; }
    return row[b.length];
  };
  const best = names.map((n) => [far(w, n), n]).sort((a, b) => a[0] - b[0])[0];
  return best && best[0] <= Math.min(2, Math.ceil(best[1].length / 3)) ? ` Did you mean "${best[1]}"?` : "";
}
const NO_THEME = "Say which theme it is, like \"theme: paper\".";
const shown = (word) => String(word).replace(/[^\w #.-]/g, "").slice(0, 30);
const or = (names) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}` : names[0]);

/** Goes over a tree once. Everything it answers with was made here from known names: nothing is copied from the file. */
function check(root, { file }) {
  const problems = [], notes = [], bad = (line, text) => { if (problems.length < MAX.problems) problems.push({ line, text }); };
  const out = { theme: "", variation: "", accent: "", order: [], design: {} }, design = out.design;
  /** Calls `known[name]` for each entry of a map, and says so for a name nobody knows. */
  const each = (node, where, known) => {
    if (!node.map) { bad(node.line, `"${where}" holds settings of its own. Put them on the lines under it.`); return; }
    const names = Object.keys(known);
    for (const e of node.map) {
      if (Object.hasOwn(known, e.name)) known[e.name](e.value, e.line, e.name);
      else bad(e.line, `We do not know "${shown(e.name)}"${where ? ` in ${where}` : ""}.${near(e.name, names) || ` It can be ${or(names)}.`}`);
    }
  };
  const plain = (v, line, name) => { if (v.map) { bad(line, `"${name}" needs a value.`); return null; } return v.text; };
  /** One of `names`, put in `into` unless it is the first, which is what happens anyway. */
  const pick = (names, into) => (v, line, name) => {
    const got = plain(v, line, name);
    if (got === null) return;
    const one = got.toLowerCase() === "center" ? "centre" : got.toLowerCase();
    if (!names.includes(one)) bad(line, `"${shown(got)}" cannot be used for ${name}.${near(got, names) || ` Use ${or(names)}.`}`);
    else if (one !== names[0]) into[name] = one;
  };
  const yesNo = (v, line, name) => {
    const got = plain(v, line, name);
    if (got === null) return null;
    if (/^(yes|true)$/i.test(got)) return true;
    if (/^(no|false)$/i.test(got)) return false;
    bad(line, `"${name}" is yes or no.`);
    return null;
  };
  const colours = (key) => (v) => {
    const got = {}, lines = {};
    const colour = (value, line, name) => {
      const raw = plain(value, line, name);
      if (raw === null) return;
      const one = raw.toLowerCase(), long = /^#[0-9a-f]{3}$/.test(one) ? `#${[...one.slice(1)].map((c) => c + c).join("")}` : one;
      if (HEX.test(long)) { got[name] = long; lines[name] = line; } else if (one === "theme") return;
      else if (name === "accent" && key === "colours" && SITE_ACCENTS.includes(one)) out.accent = one;
      else bad(line, `"${shown(raw)}" is not a colour we can use. Write it as "#" and six letters or numbers, like "#1a2b3c"${name === "accent" && key === "colours" ? `, or use ${or(SITE_ACCENTS.slice(1))}` : ""}.`);
    };
    each(v, key, Object.fromEntries(COLOURS.map((c) => [c, colour])));
    if (got.background && got.text && contrast(got.text, got.background) < 4.5) notes.push({ line: lines.text, text: `This text is hard to read on that background (${contrast(got.text, got.background).toFixed(1)} to 1, and it takes 4.5). We change it on the page until it reads.` });
    if (Object.keys(got).length) design[key] = got;
  };
  const top = {}, sections = {};
  const known = {
    ...(file ? { flexmywork: (v, line) => { if (plain(v, line, "flexmywork") !== "1") bad(line, "We can read version 1 of this file."); },
      theme: (v, line) => { const got = plain(v, line, "theme"); if (got === null) return; const one = got.toLowerCase(); if (THEMES.includes(one)) out.theme = one; else bad(line, `There is no theme "${shown(got)}".${near(got, THEMES) || ` The themes are ${or(THEMES)}.`}`); } } : {}),
    variation: (v, line) => { const got = plain(v, line, "variation"); if (got !== null) out.variation = { one: got.toLowerCase(), line }; },
    ...Object.fromEntries(Object.entries(CHOICES).map(([name, names]) => [name, pick(names, design)])),
    colours: colours("colours"), dark: colours("dark"),
    top: (v) => each(v, "top", { layout: pick(TOP.layout, top), picture: pick(TOP.picture, top) }),
    sections: (v) => each(v, "sections", Object.fromEntries(SITE_ORDER.map((part) => [part, (w, line) => {
      const one = {};
      out.order.push(part);
      if (w.map || w.text) each(w, part, {
        show: (x, l, n) => { if (yesNo(x, l, n) === false) one.show = false; },
        width: pick(SECTION.width, one), background: pick(SECTION.background, one), title: pick(SECTION.title, one),
        beside: (x, l, n) => { if (x.text?.toLowerCase() === "theme") return; const yes = yesNo(x, l, n); if (yes !== null) one.beside = yes; },
        ...(COLUMNS[part] ? { columns: (x, l, n) => { const got = plain(x, l, n); if (got === null || got.toLowerCase() === "theme") return; if (/^[1-9]$/.test(got) && +got <= COLUMNS[part]) one.columns = +got; else bad(l, `${part} can have 1 to ${COLUMNS[part]} columns.`); } } : {}),
      });
      if (Object.keys(one).length) sections[part] = one;
      void line;
    }]))),
  };
  each(root, "", known);
  if (Object.keys(top).length) design.top = top;
  if (Object.keys(sections).length) design.sections = sections;
  if (file && !out.theme && !problems.length) bad(1, NO_THEME);
  if (out.variation) {
    const { one, line } = out.variation, names = out.theme ? STYLES[out.theme] : [...new Set(Object.values(STYLES).flat())];
    if (!names.includes(one)) { if (!file || out.theme) bad(line, `There is no variation "${shown(one)}"${out.theme ? ` of ${out.theme}` : ""}.${near(one, names) || (out.theme ? ` It can be ${or(names)}.` : "")}`); }
    else if (!out.theme || one !== names[0]) design.variation = one;
  }
  return { out, problems, notes };
}

/**
 * Reads a site file. `look` is `{ theme, accent, font, order, design }`, or null when something in it is wrong;
 * `problems` say what and on which line; `notes` are worth knowing and stop nothing. Never throws.
 */
export function readSiteFile(input) {
  const no = (text) => ({ look: null, problems: [{ line: 1, text }], notes: [] });
  if (typeof input !== "string") return no("This is not a text file.");
  if (input.length > MAX.bytes) return no(`This file is too long. A site file is under ${MAX.bytes / 1024} KB.`);
  const text = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  if (/[\u0000-\u0008\u000b-\u001f\u007f]/.test(text)) return no("This is not a plain text file.");
  if (text.split("\n").length > MAX.lines) return no(`This file has too many lines. A site file is under ${MAX.lines}.`);
  if (!text.trim()) return no("This file is empty.");
  const { root, problems: first } = text.trimStart().startsWith("{") ? readJson(text) : readYaml(text);
  const { out, problems, notes } = check(root, { file: true });
  // when a line could not be read, what is missing because of it is not a second problem
  const all = [...first, ...(first.length ? problems.filter((p) => p.text !== NO_THEME) : problems)].sort((a, b) => a.line - b.line).slice(0, MAX.problems);
  if (all.length) return { look: null, problems: all, notes: [] };
  return { look: { theme: out.theme, accent: out.accent || "theme", font: "theme", order: [...new Set([...out.order, ...SITE_ORDER])], design: out.design }, problems: [], notes };
}

/** The `design` part by itself, as the app sends it to the API: `{ design }` or `{ problem }`. Strict: a name or a value we do not know refuses all of it. */
export function checkDesign(value, theme) {
  try {
    const { out, problems } = check(treeOf(value), { file: false });
    if (problems.length) return { problem: problems[0].text };
    if (out.accent) return { problem: "In the design a colour is six letters or numbers after a #." };
    const { variation } = out.design;
    if (variation && theme && !STYLES[theme]?.includes(variation)) return { problem: `There is no variation "${variation}" of ${theme}.` };
    if (variation && theme && variation === STYLES[theme][0]) delete out.design.variation;
    return { design: out.design };
  } catch (err) { if (err?.line === undefined) throw err; return { problem: err.message }; }
}

/** A look as a site file, with every setting a person may want to change. `off` are the sections that do not show. */
export function writeSiteFile(look, { json = false, off = [] } = {}) {
  const d = look.design || {}, theme = THEMES.includes(look.theme) ? look.theme : "paper", old = look.font && look.font !== "theme" ? look.font : "theme";
  const set = (k) => d[k] || CHOICES[k][0], colour = (c = {}, k, other = "theme") => c[k] || other;
  const order = [...new Set([...(look.order || []).filter((p) => SITE_ORDER.includes(p)), ...SITE_ORDER])];
  const parts = [
    ["flexmywork", 1], ["theme", theme, or(THEMES)], ["variation", d.variation && STYLES[theme].includes(d.variation) ? d.variation : STYLES[theme][0], or(STYLES[theme])], ["mode", set("mode"), or(CHOICES.mode)],
    ["headings", d.headings || old, or(CHOICES.headings)], ["text", d.text || old, "the same names"], ...["size", "corners", "space", "width", "menu"].map((k) => [k, set(k), or(CHOICES[k])]),
    ["colours", [["accent", colour(d.colours, "accent", look.accent || "theme"), `theme, a colour like "#1a2b3c", or ${or(SITE_ACCENTS.slice(1))}`], ["background", colour(d.colours, "background")], ["text", colour(d.colours, "text")]], "in the light"],
    ["dark", COLOURS.map((k) => [k, colour(d.dark, k)]), "the same, when the reader's screen is dark"],
    ["top", [["layout", d.top?.layout || "theme", or(TOP.layout)], ["picture", d.top?.picture || "theme", or(TOP.picture)]]],
    ["sections", order.map((p, i) => { const s = d.sections?.[p] || {}; return [p, [["show", !(off.includes(p) || s.show === false)], ["width", s.width || "normal", i ? "" : or(SECTION.width)], ["background", s.background || "theme", i ? "" : or(SECTION.background)], ["title", s.title || "theme", i ? "" : or(SECTION.title)],
      ...(COLUMNS[p] ? [["columns", s.columns || "theme", i ? "" : `theme, or 1 to ${COLUMNS[p]}`]] : []), ...(s.beside !== undefined || i === 1 ? [["beside", s.beside ?? "theme", i === 1 ? "yes puts it next to the section before it, no gives it a row of its own" : ""]] : [])]]; }), "in the order they stand on the page"],
  ];
  if (json) { const tree = (list) => Object.fromEntries(list.map(([k, v]) => [k, Array.isArray(v) ? tree(v) : v])); return `${JSON.stringify(tree(parts), null, 2)}\n`; }
  const lines = ["# How a Flexmywork page looks. Nothing about you is in here, so it can be shared.", "# Change a word, and the page changes. What each may be is written beside it."];
  const write = (list, deep) => { for (const [k, v, says] of list) {
    const pad = "  ".repeat(deep), value = Array.isArray(v) ? "" : ` ${v === true ? "yes" : v === false ? "no" : HEX.test(v) ? `"${v}"` : v}`;
    if (says && says.length > 70 && !Array.isArray(v)) lines.push(`${pad}# ${k}: ${says}`, `${pad}${k}:${value}`); else lines.push(`${pad}${k}:${value}${says ? `   # ${says}` : ""}`);
    if (Array.isArray(v)) write(v, deep + 1);
  } };
  write(parts, 0);
  return `${lines.join("\n")}\n`;
}
