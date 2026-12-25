// A small, tolerant reader of HTML: the page in, the words a person would read out, as plain text
// with Markdown-like marks. No library and no browser. It reads the page the way a browser does where
// it matters for safety: the inside of <script>, <style> and the like is never text, a quoted attribute
// may hold ">", and a comment ends only at "-->". It never runs anything and never fetches anything.

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
// what is inside these is not markup: it ends only at their own closing tag
const RAW = new Set(["script", "style", "textarea", "title", "xmp", "iframe", "noembed", "noframes"]);
// never part of what a person reads on the page
const DROP = new Set(["noscript", "template", "svg", "math", "canvas", "object", "nav", "footer", "aside", "form", "button", "select", "dialog", "menu", "audio", "video", "map"]);
const BLOCK = new Set(["address", "article", "blockquote", "body", "caption", "center", "dd", "details", "div", "dl", "dt", "fieldset", "figcaption", "figure",
  "header", "hgroup", "hr", "html", "main", "ol", "p", "pre", "section", "summary", "table", "tbody", "tfoot", "thead", "tr", "ul"]);
const DROP_ROLE = new Set(["navigation", "contentinfo", "dialog", "alertdialog", "search", "complementary", "banner"]);
// cookie notices and page furniture, by the names sites give them
const DROP_NAME = /(?:^|[\s_-])(?:cookies?|cookiebot|consent|gdpr|onetrust|breadcrumbs?|sidebar|advert\w*|popup|newsletter|social|share)(?:[\s_-]|$)/i;

const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”",
  bull: "•", middot: "·", copy: "©", reg: "®", trade: "™", euro: "€", pound: "£", yen: "¥", cent: "¢", deg: "°", times: "×", laquo: "«", raquo: "»",
  eacute: "é", egrave: "è", aacute: "á", agrave: "à", uuml: "ü", ouml: "ö", auml: "ä", ntilde: "ñ", ccedil: "ç", szlig: "ß", zwnj: "", zwj: "", shy: "", ensp: " ", emsp: " ", thinsp: " " };
export function decodeEntities(text) {
  return text.replace(/&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([a-zA-Z][a-zA-Z0-9]{1,10}));/g, (whole, dec, hex, name) => {
    if (name) return Object.hasOwn(NAMED, name) ? NAMED[name] : whole;
    const code = dec ? Number(dec) : parseInt(hex, 16);
    if (code === 0xa0) return " ";
    if (code < 32 || (code >= 0x7f && code < 0xa0) || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return " ";
    return String.fromCodePoint(code);
  });
}

const closers = new Map();   // "script" -> /<\/script[\s/>]/gi
const closer = (name) => closers.get(name) || closers.set(name, new RegExp(`</${name}(?=[\\s/>])`, "gi")).get(name);
const space = (c) => c === " " || c === "\n" || c === "\t" || c === "\r" || c === "\f";

/** The page as a run of pieces: { text }, { open, attrs }, { close }, { raw, attrs, text }. One pass, no going back. */
export function* tokens(html) {
  const n = html.length;
  let i = 0;
  while (i < n) {
    const lt = html.indexOf("<", i);
    if (lt === -1) { yield { text: html.slice(i) }; return; }
    if (lt > i) yield { text: html.slice(i, lt) };
    i = lt;
    const next = html[i + 1] || "";
    if (html.startsWith("<!--", i)) {
      const end = html.indexOf("-->", i + 4);
      i = end === -1 ? n : end + 3;
    } else if (next === "!" || next === "?") {   // doctype, CDATA and other things that are not content
      const end = html.indexOf(">", i + 2);
      i = end === -1 ? n : end + 1;
    } else if (next === "/" && /[a-zA-Z]/.test(html[i + 2] || "")) {
      const end = html.indexOf(">", i + 2);
      const stop = end === -1 ? n : end;
      yield { close: html.slice(i + 2, stop).split(/[\s/]/)[0].toLowerCase() };
      i = stop + 1;
    } else if (/[a-zA-Z]/.test(next)) {
      let j = i + 1;
      while (j < n && !space(html[j]) && html[j] !== ">" && html[j] !== "/") j++;
      const name = html.slice(i + 1, j).toLowerCase();
      const attrs = {};
      for (;;) {   // attributes: name, name=value, name="a > b", name='...'
        while (j < n && (space(html[j]) || html[j] === "/")) j++;
        if (j >= n || html[j] === ">") break;
        const a = j;
        while (j < n && !space(html[j]) && html[j] !== "=" && html[j] !== ">" && html[j] !== "/") j++;
        if (j === a) { j++; continue; }   // a stray "=": step over it
        const key = html.slice(a, j).toLowerCase();
        while (j < n && space(html[j])) j++;
        let value = "";
        if (html[j] === "=") {
          j++;
          while (j < n && space(html[j])) j++;
          const quote = html[j];
          if (quote === '"' || quote === "'") {
            const end = html.indexOf(quote, j + 1);
            value = html.slice(j + 1, end === -1 ? n : end);
            j = end === -1 ? n : end + 1;
          } else {
            const b = j;
            while (j < n && !space(html[j]) && html[j] !== ">") j++;
            value = html.slice(b, j);
          }
        }
        if (!Object.hasOwn(attrs, key) && key !== "__proto__") attrs[key] = decodeEntities(value);
      }
      i = j + 1;   // past the ">"
      if (RAW.has(name)) {
        const re = closer(name);
        re.lastIndex = i;
        const m = re.exec(html);
        const stop = m ? m.index : n;
        yield { raw: name, attrs, text: html.slice(i, stop) };
        const end = m ? html.indexOf(">", stop) : -1;
        i = end === -1 ? n : end + 1;
      } else yield { open: name, attrs };
    } else {   // a "<" that opens nothing is a "<"
      yield { text: "<" };
      i += 1;
    }
  }
}

function dropped(name, attrs) {
  if (DROP.has(name)) return true;
  if (Object.hasOwn(attrs, "hidden") || attrs["aria-hidden"] === "true" || DROP_ROLE.has((attrs.role || "").toLowerCase())) return true;
  if (/display\s*:\s*none|visibility\s*:\s*hidden/i.test(attrs.style || "")) return true;
  return DROP_NAME.test(attrs.class || "") || DROP_NAME.test(attrs.id || "");
}

/**
 * Reads a page. Answers its title, its <meta> values, its JSON-LD blocks (as text, not parsed) and its
 * blocks of text in order: { text, list, main }. `main` says the block sits inside <main>, <article> or
 * role="main".
 */
export function read(html) {
  const blocks = [], meta = {}, ld = [], lists = [];
  let title = "", buf = "", prefix = "", isList = false, pre = 0;
  let skip = null, main = null;   // { name, depth }: the element being left out, and the one holding the main content
  const flush = () => {
    const text = pre
      ? buf.replace(/\r/g, "").split("\n").map((l) => l.trimEnd()).join("\n").replace(/^\n+|\n+$/g, "")
      : buf.split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n");
    buf = "";
    if (!text) return;
    blocks.push({ text: prefix + text, list: isList, main: !!main });
    prefix = ""; isList = false;
  };

  for (const t of tokens(html)) {
    if (t.raw !== undefined) {
      if (t.raw === "title" && !title && !skip) title = decodeEntities(t.text).replace(/\s+/g, " ").trim();
      else if (t.raw === "script" && /^application\/ld\+json/i.test((t.attrs.type || "").trim()) && ld.length < 20) ld.push(t.text);
      else if (t.raw === "textarea" && !skip) buf += " ";
      continue;   // the inside of a script or a style is never text
    }
    if (t.open === "meta") {
      const key = (t.attrs.property || t.attrs.name || "").toLowerCase();
      if (key && t.attrs.content && !Object.hasOwn(meta, key) && key !== "__proto__") meta[key] = t.attrs.content.replace(/\s+/g, " ").trim();
      continue;
    }
    if (skip) {
      if (t.open === skip.name) skip.depth += 1;
      else if (t.close === skip.name && --skip.depth === 0) skip = null;
      continue;
    }
    if (t.text !== undefined) { buf += pre ? decodeEntities(t.text) : decodeEntities(t.text.replace(/\s+/g, " ")); continue; }   // a new line in the source is only a space

    const name = t.open || t.close;
    const heading = /^h[1-6]$/.test(name);
    if (t.open) {
      if (VOID.has(name)) {
        if (name === "br") buf += "\n";
        else if (name === "hr") flush();
        continue;
      }
      if (name !== "html" && name !== "body" && dropped(name, t.attrs)) {
        flush();
        skip = { name, depth: 1 };
        continue;
      }
      if (main) { if (name === main.name) main.depth += 1; }
      else if (name === "main" || name === "article" || (t.attrs.role || "").toLowerCase() === "main") { flush(); main = { name, depth: 1 }; }
      if (heading) { flush(); prefix = `${"#".repeat(Number(name[1]))} `; }
      else if (name === "li") {
        flush();
        const list = lists.at(-1);
        prefix = `${"  ".repeat(Math.max(0, lists.length - 1))}${list?.ordered ? `${++list.n}. ` : "- "}`;
        isList = true;
      } else if (name === "ul" || name === "ol") { flush(); lists.push({ ordered: name === "ol", n: 0 }); }
      else if (name === "td" || name === "th") { if (buf.trim()) buf += " | "; }
      else if (name === "pre") { flush(); pre += 1; }
      else if (BLOCK.has(name)) flush();
    } else {
      if (heading || name === "li") { flush(); prefix = ""; isList = false; }
      else if (name === "ul" || name === "ol") { flush(); lists.pop(); }
      else if (name === "pre") { flush(); pre = Math.max(0, pre - 1); }
      else if (name === "td" || name === "th") buf += " ";
      else if (BLOCK.has(name)) flush();
      if (main && name === main.name && --main.depth === 0) { flush(); main = null; }
    }
  }
  flush();
  return { title, meta, ld, blocks };
}

/** Blocks as one text: a blank line between paragraphs, list items on following lines. */
export const join = (blocks) => blocks.map((b, i) => (i ? (b.list && blocks[i - 1].list ? "\n" : "\n\n") : "") + b.text).join("");

/** The blocks that are the page's own content: what is inside <main> or <article> when that is most of it. */
export function content(blocks) {
  const inMain = blocks.filter((b) => b.main);
  return join(inMain).length >= 200 ? inMain : blocks;
}

/** A piece of HTML (a job description inside JSON-LD, say) as text. */
export const toText = (html) => join(read(String(html)).blocks);
