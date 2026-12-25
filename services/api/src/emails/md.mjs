// A small Markdown reader for emails written in the admin console: headings, bold, italic, links,
// pictures and lists. Everything typed is escaped first, so it can never become markup of its own.
// Gives email-safe HTML (inline styles) and a plain-text version.
import { C, esc } from "./layout.mjs";

const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const safe = (url) => (/^(https:\/\/|mailto:)/i.test(url) ? url : "#");
const inline = (s) => esc(s)
  .replace(/!\[([^\]]*)\]\((https:\/\/[^)\s]+)\)/g, (_, alt, src) => `<img src="${src}" alt="${alt}" width="512" style="display:block;border:0;width:100%;max-width:512px;height:auto;border-radius:14px;margin:6px 0;" />`)
  .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, text, url) => `<a href="${safe(url)}" style="color:${C.ink};font-weight:bold;text-decoration:underline;">${text}</a>`)
  .replace(/\*\*([^*]+)\*\*/g, `<strong style="color:${C.ink};">$1</strong>`)
  .replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>");
const P = `margin:16px 0 0;font-family:${FONT};font-size:17px;line-height:1.62;color:${C.soft};`;

export function mdEmail(text) {
  const out = [];
  let list = "", para = [];
  const flush = () => {
    if (para.length) { out.push(`<p style="${P}">${para.map(inline).join(" ")}</p>`); para = []; }
    if (list) { out.push(`</${list}>`); list = ""; }
  };
  for (const raw of String(text ?? "").slice(0, 20000).split("\n")) {
    const line = raw.trimEnd();
    let m;
    if (!line.trim()) flush();
    else if ((m = line.match(/^#{1,3}\s+(.*)$/))) { flush(); out.push(`<h2 style="margin:26px 0 0;font-family:${FONT};font-size:21px;line-height:1.25;letter-spacing:-0.01em;color:${C.ink};">${inline(m[1])}</h2>`); }
    else if ((m = line.match(/^(\d+\.|[-*])\s+(.*)$/))) {
      const kind = /\d/.test(m[1]) ? "ol" : "ul";
      if (para.length || (list && list !== kind)) flush();
      if (!list) { list = kind; out.push(`<${kind} style="margin:12px 0 0;padding:0 0 0 22px;font-family:${FONT};font-size:17px;line-height:1.6;color:${C.soft};">`); }
      out.push(`<li style="margin:4px 0;">${inline(m[2])}</li>`);
    } else { if (list) flush(); para.push(line); }
  }
  flush();
  return out.join("");
}
export const mdText = (text) => String(text ?? "").replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1").replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, "$1 ($2)").replace(/\*\*?([^*]+)\*\*?/g, "$1").replace(/^#{1,3}\s+/gm, "");
