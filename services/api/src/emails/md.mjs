// A small Markdown reader for emails written in the admin console. Everything typed is escaped first,
// so it can never become markup of its own. Gives email-safe HTML (tables and inline styles, which is
// what mail apps keep) and a plain-text version.
//
// What it reads, each as the console's writer writes it (infra/admin/js/markdown.js):
//   ## heading                         a heading
//   - item, 1. item                    lists
//   **bold** *italic* [words](https://…)   inside a line
//   ---                                a divider
//   > words                            a quote
//   > **Note:** words                  a callout (also Tip and Important)
//   ![what it shows](https://…)        a picture, alone in its paragraph; *a line under it* as the caption;
//                                      an address that ends in #wide runs to the edges of the card
//   two or three picture lines         a gallery, side by side
//   [**Words**](https://…)             a button, alone in its paragraph
//   [Title](https://…)                 a link as a card, alone in its paragraph; *a line under it* says more
//   [![what it shows](https://…)](https://…)   a picture that is a link
//   :::word choices … :::              the blocks with a start and an end: title, video, cols, card, button,
//                                      space and social. Their exact form is in services/admin/API.md.
import { C, esc } from "./layout.mjs";

const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const MONO = "ui-monospace, Menlo, Consolas, 'Courier New', monospace";
const COLUMN = 572, EDGE = 640;   // the width of the text column, and of the card less its rim
// what a block may be coloured with: [background, words on it, quieter words on it]
const ON_ACCENT = "#14161b";   // the ink, one step off, so a theme (layout.mjs) can tell it apart and turn it white on a dark accent
export const COLOURS = { ink: [C.ink, "#ffffff", "#d9d6cc"], accent: [C.accent, ON_ACCENT, ON_ACCENT], teal: ["#1fa59c", C.ink, C.ink], sun: ["#f2b705", C.ink, C.ink], paper: ["#fff3e6", C.ink, C.soft], plain: [C.card, C.ink, C.soft] };
export const BLOCKS = ["title", "video", "cols", "card", "button", "space", "social"], ALIGNS = ["left", "center", "right"], SPACES = { small: 12, medium: 28, large: 56 };

const safe = (url) => (/^(https:\/\/|mailto:)/i.test(url) ? url : "#");
const inline = (s) => esc(s)
  .replace(/!\[([^\]]*)\]\((https:\/\/[^)\s]+)\)/g, (_, alt, src) => `<img src="${src}" alt="${alt}" width="${COLUMN}" style="display:block;border:0;width:100%;max-width:${COLUMN}px;height:auto;border-radius:14px;margin:6px 0;" />`)
  .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, text, url) => `<a href="${safe(url)}" style="color:${C.ink};font-weight:bold;text-decoration:underline;">${text}</a>`)
  .replace(/\*\*([^*]+)\*\*/g, `<strong style="color:${C.ink};">$1</strong>`)
  .replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>");
const P = `margin:16px 0 0;font-family:${FONT};font-size:17px;line-height:1.62;color:${C.soft};`;

// ---- the blocks. Each is one table, because mail apps keep tables where they drop other layout. ----
const PIC = /^!\[([^\]]*)\]\((https:\/\/[^)\s"'<>]+)\)$/, LINKED = /^\[!\[([^\]]*)\]\((https:\/\/[^)\s"'<>]+)\)\]\((https:\/\/[^)\s"'<>]+)\)$/, CAPTION = /^\*([^*]+)\*$/;
const BUTTON = /^\[\*\*([^\]*]+)\*\*\]\((https:\/\/[^)\s"'<>]+)\)$/, CARD = /^\[([^\]]+)\]\((https:\/\/[^)\s"'<>]+)\)$/;
const table = (style, rows) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="${style}">${rows}</table>`;
const caption = (text) => (text ? `<tr><td align="center" style="padding:8px 0 0;font-family:${FONT};font-size:13.5px;line-height:1.5;color:${C.muted};">${esc(text)}</td></tr>` : "");
const img = (alt, src, width, radius) => `<img src="${esc(src.replace(/#(wide|full)$/, ""))}" alt="${esc(alt)}" width="${width}" style="display:block;border:0;width:100%;max-width:${width}px;height:auto;border-radius:${radius}px;" />`;

function picture(alt, src, cap, link) {
  const wide = /#(wide|full)$/.test(src), pic = img(alt, src, wide ? EDGE : COLUMN, wide ? 20 : 14);
  const html = table("margin:22px 0 0;", `<tr><td style="font-size:0;line-height:0;">${link ? `<a href="${esc(link)}" style="text-decoration:none;">${pic}</a>` : pic}</td></tr>${caption(cap)}`);
  return { wide, html };
}
function gallery(pics, cap) {
  const gap = 10, width = Math.floor((COLUMN - gap * (pics.length - 1)) / pics.length), share = Math.floor(100 / pics.length);
  const cells = pics.map(([alt, src], i) => `<td width="${share}%" valign="top" style="padding:0 ${i === pics.length - 1 ? 0 : gap}px 0 0;font-size:0;line-height:0;">${img(alt, src, width, 12)}</td>`).join("");
  return { html: table("margin:22px 0 0;", `<tr>${cells}</tr>${cap ? `<tr><td colspan="${pics.length}" align="center" style="padding:8px 0 0;font-family:${FONT};font-size:13.5px;line-height:1.5;color:${C.muted};">${esc(cap)}</td></tr>` : ""}`) };
}
const button = (label, url) => ({ html: table("margin:26px 0 0;", `<tr><td align="center"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:999px;background:${C.ink};">`
  + `<a href="${esc(url)}" style="display:inline-block;padding:14px 30px;font-family:${FONT};font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:999px;">${esc(label)}</a></td></tr></table></td></tr>`) });
const host = (url) => url.replace(/^https:\/\//, "").split(/[/?#]/)[0];
const card = (title, url, about) => ({ html: table(`margin:22px 0 0;border:1px solid ${C.line};border-radius:14px;`, `<tr><td style="padding:16px 18px;font-family:${FONT};">`
  + `<a href="${esc(url)}" style="font-size:16.5px;line-height:1.35;font-weight:bold;color:${C.ink};text-decoration:none;">${esc(title)}</a>`
  + (about ? `<div style="padding-top:4px;font-size:14.5px;line-height:1.5;color:${C.soft};">${esc(about)}</div>` : "")
  + `<div style="padding-top:8px;font-family:${MONO};font-size:11.5px;letter-spacing:0.06em;color:${C.muted};">${esc(host(url))}</div></td></tr>`) });
const divider = () => ({ html: table("", `<tr><td style="padding:30px 0 0;"><div style="border-top:1px solid ${C.line};font-size:0;line-height:0;">&nbsp;</div></td></tr>`) });
function quote(lines) {
  const m = lines[0].match(/^\*\*(Note|Tip|Important):\*\*\s*(.*)$/);
  if (m) {
    const rest = [m[2], ...lines.slice(1)].filter((l) => l.trim());
    return { html: table("margin:22px 0 0;background:#fff3e6;border-radius:14px;", `<tr><td style="padding:16px 18px;font-family:${FONT};">`
      + `<div style="font-family:${MONO};font-size:11px;font-weight:bold;letter-spacing:0.16em;text-transform:uppercase;color:${C.accent};">${m[1]}</div>`
      + `<div style="padding-top:6px;font-size:16px;line-height:1.6;color:${C.ink};">${rest.map(inline).join("<br />")}</div></td></tr>`) };
  }
  return { html: table("margin:22px 0 0;", `<tr><td width="3" style="width:3px;background:${C.accent};font-size:0;line-height:0;">&nbsp;</td>`
    + `<td style="padding:2px 0 2px 16px;font-family:${FONT};font-size:17px;line-height:1.6;color:${C.ink};">${lines.filter((l) => l.trim()).map(inline).join("<br />")}</td></tr>`) };
}
// a paragraph that is one of the blocks above, or null
function special(lines) {
  const t = lines.map((l) => l.trim());
  const cap = t.length > 1 && !PIC.test(t[t.length - 1]) ? t[t.length - 1].match(CAPTION) : null, body = cap ? t.slice(0, -1) : t;
  const pics = body.map((l) => l.match(PIC));
  if (pics.every(Boolean) && pics.length <= 3 && (pics.length > 1 || t.length <= 2)) return pics.length === 1 ? picture(pics[0][1], pics[0][2], cap?.[1]) : gallery(pics.map((m) => [m[1], m[2]]), cap?.[1]);
  if (body.length === 1 && LINKED.test(body[0])) { const m = body[0].match(LINKED); return picture(m[1], m[2], cap?.[1], m[3]); }
  if (t.length === 1 && BUTTON.test(t[0])) { const m = t[0].match(BUTTON); return button(m[1], m[2]); }
  if (body.length === 1 && t.length <= 2 && (t.length === 1 || cap) && CARD.test(body[0])) { const m = body[0].match(CARD); return card(m[1], m[2], cap?.[1]); }
  return null;
}

// ---- the blocks with a start and an end ----
const OPEN = /^:::([a-z]+)((?: +[a-z]+)*)\s*$/, SHUT = /^:::\s*$/;
/** Is this line the start of a block we know, and does the block end? { name, words, lines, next } or null. Used by the site's reader (services/admin/src/blog.mjs) too. */
export function fenced(lines, i) {
  const m = lines[i].trimEnd().match(OPEN);
  if (!m || !BLOCKS.includes(m[1])) return null;
  for (let j = i + 1; j < lines.length; j++) {
    if (SHUT.test(lines[j].trimEnd())) return { name: m[1], words: m[2].trim().split(/ +/).filter(Boolean), lines: lines.slice(i + 1, j).map((l) => l.trimEnd()), next: j + 1 };
    if (OPEN.test(lines[j].trimEnd())) return null;   // another block begins: this one was never closed
  }
  return null;
}
export const pick = (words, from, base) => words.find((w) => (Array.isArray(from) ? from.includes(w) : Object.hasOwn(from, w))) || base;
/** The id of a YouTube video from any of its usual addresses, or "". */
export function youtube(url) {
  const m = String(url ?? "").trim().match(/^https:\/\/(?:(?:www\.|m\.)?youtube\.com\/(?:watch\?(?:[^\s#]*&)?v=|embed\/|shorts\/|live\/)|www\.youtube-nocookie\.com\/embed\/|youtu\.be\/)([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])/);
  return m ? m[1] : "";
}
export const LINE_LINK = /^\[([^\]]+)\]\((https:\/\/[^)\s"'<>]+)\)$/;
/** The parts of a video block: { id, title, cover: { alt, src } | null }, or null when its address is not a YouTube one. */
export function videoOf(lines) {
  const t = lines.map((l) => l.trim()).filter(Boolean), id = youtube(t[0]);
  if (!id) return null;
  const cover = t.slice(1).map((l) => l.match(PIC)).find(Boolean), title = t.slice(1).find((l) => !PIC.test(l)) || "";
  return { id, title: title.replace(/[*`]/g, "").slice(0, 160) || "Watch the video", cover: cover ? { alt: cover[1], src: cover[2].replace(/#(wide|full)$/, "") } : null };
}
/** Two columns: the lines before the first --- and the lines after it. */
export function columnsOf(lines) { const i = lines.findIndex((l) => /^-{3,}$/.test(l.trim())); return i < 0 ? [lines, []] : [lines.slice(0, i), lines.slice(i + 1)]; }

// what is inside a card or a column, no wider than its cell: Outlook goes by the width attribute alone
const inside = (lines, width) => parts(lines.join("\n"), true).map((p) => p.html).join("").replace(/<img [^>]*>/g, (tag) => tag.replace(/width="(\d+)"/, (_, n) => `width="${Math.min(Number(n), width)}"`));
// words in a coloured card take its colours; on ink, a button turns round: a white pill with ink words
const recolour = (html, [ground, ink, soft]) => html.replace(/<[^>]+>/g, (tag) => tag.replace(/([";])(background|color):(#[0-9a-f]{6})(?=;)/g, (all, before, what, hex) => {
  if (what === "color") return `${before}color:${hex === C.soft ? soft : hex === C.ink ? ink : ground === C.ink && hex === "#ffffff" ? C.ink : hex}`;
  return ground === C.ink && hex === C.ink ? `${before}background:#ffffff` : all;
}));
function block3({ name, words, lines }) {
  const t = lines.map((l) => l.trim()).filter(Boolean);
  if (name === "space") return { html: table("", `<tr><td height="${SPACES[pick(words, SPACES, "medium")]}" style="height:${SPACES[pick(words, SPACES, "medium")]}px;font-size:0;line-height:0;">&nbsp;</td></tr>`) };
  if (name === "title") {
    if (!t.length) return null;
    const c = COLOURS[pick(words, COLOURS, "ink")], align = pick(words, ALIGNS, "left"), big = t[0].replace(/^#{1,4}\s+/, "");
    return { wide: true, html: table(`margin:22px 0 0;background:${c[0]};border-radius:20px;`, `<tr><td class="px" align="${align}" bgcolor="${c[0]}" style="padding:34px;border-radius:20px;font-family:${FONT};text-align:${align};">`
      + `<div style="font-size:30px;line-height:1.12;font-weight:800;letter-spacing:-0.03em;color:${c[1]};">${esc(big)}</div>`
      + (t.length > 1 ? `<div style="padding-top:8px;font-size:16px;line-height:1.5;color:${c[2]};">${t.slice(1).map(esc).join("<br />")}</div>` : "") + "</td></tr>") };
  }
  if (name === "video") {
    // a picture that is a link, and a bar with a play mark under it: a mark laid over a picture is lost in Outlook
    const v = videoOf(lines);
    if (!v) return null;
    const url = `https://www.youtube.com/watch?v=${v.id}`, pic = v.cover ? v.cover.src : `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`;
    return { html: table(`margin:22px 0 0;background:${C.ink};border-radius:14px;`, `<tr><td style="font-size:0;line-height:0;"><a href="${url}" style="text-decoration:none;">${img(v.cover?.alt || v.title, pic, COLUMN, 14)}</a></td></tr>`
      + `<tr><td bgcolor="${C.ink}" style="padding:14px 18px;border-radius:0 0 14px 14px;font-family:${FONT};font-size:16px;line-height:1.35;font-weight:bold;"><a href="${url}" style="color:#ffffff;text-decoration:none;"><span style="color:${C.accent};">&#9654;</span>&nbsp; ${esc(v.title)}</a></td></tr>`) };
  }
  if (name === "cols") {
    const [a, b] = columnsOf(lines), w = Math.floor((COLUMN - 20) / 2), cell = (l, last) => `<td class="col" width="50%" valign="top" style="padding:0 ${last ? 0 : 10}px 0 ${last ? 10 : 0}px;">${inside(l, w)}</td>`;
    return { html: table("margin:8px 0 0;", `<tr>${cell(a, false)}${cell(b, true)}</tr>`) };
  }
  if (name === "card") {
    const key = pick(words, COLOURS, "plain"), c = COLOURS[key];
    return { html: table(`margin:22px 0 0;background:${c[0]};border-radius:14px;${key === "plain" ? `border:1px solid ${C.line};` : ""}`, `<tr><td bgcolor="${c[0]}" style="padding:4px 20px 20px;border-radius:14px;">${key === "plain" ? inside(lines, COLUMN - 40) : recolour(inside(lines, COLUMN - 40), c)}</td></tr>`) };
  }
  if (name === "button") {
    const m = t.length === 1 && t[0].replace(/^\[\*\*([^\]*]+)\*\*\]/, "[$1]").match(LINE_LINK);
    if (!m) return null;
    const key = pick(words, COLOURS, "ink"), c = COLOURS[key], align = pick(words, ALIGNS, "center");
    return { html: table("margin:26px 0 0;", `<tr><td align="${align}"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td bgcolor="${c[0]}" style="border-radius:999px;background:${c[0]};${key === "plain" ? `border:1px solid ${C.ink};` : ""}">`
      + `<a href="${esc(m[2])}" style="display:inline-block;padding:14px 30px;font-family:${FONT};font-size:16px;font-weight:bold;color:${c[1]};text-decoration:none;border-radius:999px;">${esc(m[1])}</a></td></tr></table></td></tr>`) };
  }
  if (name === "social") {
    const links = t.map((l) => l.match(LINE_LINK)).filter(Boolean).slice(0, 8), align = pick(words, ALIGNS, "center");
    if (!links.length) return null;
    return { html: table("margin:26px 0 0;", `<tr><td align="${align}" style="font-family:${FONT};font-size:15px;line-height:1.8;color:${C.muted};">${links.map((m) => `<a href="${esc(m[2])}" style="color:${C.ink};font-weight:bold;text-decoration:underline;">${esc(m[1])}</a>`).join(" &nbsp;&middot;&nbsp; ")}</td></tr>`) };
  }
  return null;
}

/** The body as pieces, in order: { html, wide }. A wide piece runs to the edges of the card (layout.mjs gives it its own row). */
export const mdEmailParts = (text) => parts(text, false);
function parts(text, nested) {
  const out = [];
  let list = "", para = [], quoted = [], open = [];
  const push = (html) => open.push(html);
  const flush = () => {
    if (para.length) { const s = special(para); if (s) block(s); else push(`<p style="${P}">${para.map(inline).join(" ")}</p>`); para = []; }
    if (quoted.length) { block(quote(quoted)); quoted = []; }
    if (list) { push(`</${list}>`); list = ""; }
  };
  const close = () => { if (open.length) { out.push({ wide: false, html: open.join("") }); open = []; } };
  function block(b) { if (b.wide) { close(); out.push({ wide: true, html: b.html }); } else push(b.html); }
  const lines = String(text ?? "").slice(0, 20000).split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trimEnd();
    let m;
    if (!nested && line.startsWith(":::")) {
      const f = fenced(lines, i), b = f && block3(f);
      if (b) { flush(); block(b); i = f.next - 1; continue; }   // anything else that starts with ::: is plain text
    }
    if (!line.trim()) flush();
    else if ((m = line.match(/^#{1,3}\s+(.*)$/))) { flush(); push(`<h2 style="margin:26px 0 0;font-family:${FONT};font-size:21px;line-height:1.25;letter-spacing:-0.01em;color:${C.ink};">${inline(m[1])}</h2>`); }
    else if (/^(-{3,}|\*{3,})$/.test(line.trim())) { flush(); block(divider()); }
    else if ((m = line.match(/^>\s?(.*)$/))) { if (para.length || list) flush(); quoted.push(m[1]); }
    else if ((m = line.match(/^(\d+\.|[-*])\s+(.*)$/))) {
      const kind = /\d/.test(m[1]) ? "ol" : "ul";
      if (para.length || quoted.length || (list && list !== kind)) flush();
      if (!list) { list = kind; push(`<${kind} style="margin:12px 0 0;padding:0 0 0 22px;font-family:${FONT};font-size:17px;line-height:1.6;color:${C.soft};">`); }
      push(`<li style="margin:4px 0;">${inline(m[2])}</li>`);
    } else if (list && /^\s{2,}\S/.test(line)) push(open.pop().replace(/<\/li>$/, () => ` ${inline(line.trim())}</li>`));   // a list line that goes on, set in, on the next line
    else { if (list || quoted.length) flush(); para.push(line); }
  }
  flush(); close();
  return out;
}
/** The body as one piece of HTML, for one cell. A wide picture is as wide as the cell here. */
export const mdEmail = (text) => mdEmailParts(text).map((p) => p.html).join("");
// In plain text a block is its words: the lines that start and end it go, and a video is its title and address.
const plainBlocks = (text) => {
  const lines = String(text ?? "").split("\n"), out = [];
  for (let i = 0; i < lines.length; i++) {
    const f = lines[i].startsWith(":::") ? fenced(lines, i) : null;
    if (!f) { out.push(lines[i]); continue; }
    const v = f.name === "video" ? videoOf(f.lines) : null;
    out.push(...(v ? [`${v.title}: https://www.youtube.com/watch?v=${v.id}`] : f.name === "cols" ? f.lines.map((l) => (/^-{3,}$/.test(l.trim()) ? "" : l)) : f.lines));
    i = f.next - 1;
  }
  return out.join("\n");
};
export const mdText = (text) => plainBlocks(text).replace(/#(wide|full)\)/g, ")").replace(/\[!\[([^\]]*)\]\([^)]+\)\]\(([^)\s]+)\)/g, "$1 ($2)").replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1").replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, "$1 ($2)").replace(/\*\*?([^*]+)\*\*?/g, "$1").replace(/^#{1,3}\s+/gm, "").replace(/^(-{3,}|\*{3,})$/gm, "- - -");
/** What layout.mjs takes as `body`. */
export const mdBody = (text) => ({ html: mdEmail(text), text: mdText(text), parts: mdEmailParts(text) });
