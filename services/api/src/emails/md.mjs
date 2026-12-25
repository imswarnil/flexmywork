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
import { C, esc } from "./layout.mjs";

const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const MONO = "ui-monospace, Menlo, Consolas, 'Courier New', monospace";
const COLUMN = 572, EDGE = 640;   // the width of the text column, and of the card less its rim
const CALLOUTS = { note: "Note", tip: "Tip", important: "Important" };

const safe = (url) => (/^(https:\/\/|mailto:)/i.test(url) ? url : "#");
const inline = (s) => esc(s)
  .replace(/!\[([^\]]*)\]\((https:\/\/[^)\s]+)\)/g, (_, alt, src) => `<img src="${src}" alt="${alt}" width="${COLUMN}" style="display:block;border:0;width:100%;max-width:${COLUMN}px;height:auto;border-radius:14px;margin:6px 0;" />`)
  .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, text, url) => `<a href="${safe(url)}" style="color:${C.ink};font-weight:bold;text-decoration:underline;">${text}</a>`)
  .replace(/\*\*([^*]+)\*\*/g, `<strong style="color:${C.ink};">$1</strong>`)
  .replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>");
const P = `margin:16px 0 0;font-family:${FONT};font-size:17px;line-height:1.62;color:${C.soft};`;

// ---- the blocks. Each is one table, because mail apps keep tables where they drop other layout. ----
const PIC = /^!\[([^\]]*)\]\((https:\/\/[^)\s"'<>]+)\)$/, CAPTION = /^\*([^*]+)\*$/;
const BUTTON = /^\[\*\*([^\]*]+)\*\*\]\((https:\/\/[^)\s"'<>]+)\)$/, CARD = /^\[([^\]]+)\]\((https:\/\/[^)\s"'<>]+)\)$/;
const table = (style, rows) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="${style}">${rows}</table>`;
const caption = (text) => (text ? `<tr><td align="center" style="padding:8px 0 0;font-family:${FONT};font-size:13.5px;line-height:1.5;color:${C.muted};">${esc(text)}</td></tr>` : "");
const img = (alt, src, width, radius) => `<img src="${esc(src.replace(/#wide$/, ""))}" alt="${esc(alt)}" width="${width}" style="display:block;border:0;width:100%;max-width:${width}px;height:auto;border-radius:${radius}px;" />`;

function picture(alt, src, cap) {
  const wide = /#wide$/.test(src);
  const html = table("margin:22px 0 0;", `<tr><td style="font-size:0;line-height:0;">${img(alt, src, wide ? EDGE : COLUMN, wide ? 20 : 14)}</td></tr>${caption(cap)}`);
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
  if (t.length === 1 && BUTTON.test(t[0])) { const m = t[0].match(BUTTON); return button(m[1], m[2]); }
  if (body.length === 1 && t.length <= 2 && (t.length === 1 || cap) && CARD.test(body[0])) { const m = body[0].match(CARD); return card(m[1], m[2], cap?.[1]); }
  return null;
}

/** The body as pieces, in order: { html, wide }. A wide piece runs to the edges of the card (layout.mjs gives it its own row). */
export function mdEmailParts(text) {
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
  for (const raw of String(text ?? "").slice(0, 20000).split("\n")) {
    const line = raw.trimEnd();
    let m;
    if (!line.trim()) flush();
    else if ((m = line.match(/^#{1,3}\s+(.*)$/))) { flush(); push(`<h2 style="margin:26px 0 0;font-family:${FONT};font-size:21px;line-height:1.25;letter-spacing:-0.01em;color:${C.ink};">${inline(m[1])}</h2>`); }
    else if (/^(-{3,}|\*{3,})$/.test(line.trim())) { flush(); block(divider()); }
    else if ((m = line.match(/^>\s?(.*)$/))) { if (para.length || list) flush(); quoted.push(m[1]); }
    else if ((m = line.match(/^(\d+\.|[-*])\s+(.*)$/))) {
      const kind = /\d/.test(m[1]) ? "ol" : "ul";
      if (para.length || quoted.length || (list && list !== kind)) flush();
      if (!list) { list = kind; push(`<${kind} style="margin:12px 0 0;padding:0 0 0 22px;font-family:${FONT};font-size:17px;line-height:1.6;color:${C.soft};">`); }
      push(`<li style="margin:4px 0;">${inline(m[2])}</li>`);
    } else { if (list || quoted.length) flush(); para.push(line); }
  }
  flush(); close();
  return out;
}
/** The body as one piece of HTML, for one cell. A wide picture is as wide as the cell here. */
export const mdEmail = (text) => mdEmailParts(text).map((p) => p.html).join("");
export const mdText = (text) => String(text ?? "").replace(/#wide\)/g, ")").replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1").replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, "$1 ($2)").replace(/\*\*?([^*]+)\*\*?/g, "$1").replace(/^#{1,3}\s+/gm, "").replace(/^(-{3,}|\*{3,})$/gm, "- - -");
/** What layout.mjs takes as `body`. */
export const mdBody = (text) => ({ html: mdEmail(text), text: mdText(text), parts: mdEmailParts(text) });
