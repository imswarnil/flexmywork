// One layout for every email we send, so the welcome note and later product updates look alike.
// Email-safe HTML: tables, inline styles, system fonts (web fonts do not load in most mail apps).
// Pictures are PNG files on the site, drawn by scripts/email-art.mjs (mail apps do not show SVG).
export const C = { bg: "#f6f4ee", card: "#ffffff", ink: "#14161a", soft: "#4a4e57", muted: "#7b7f88", accent: "#ff5a1f", line: "#dedad0" };
const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const MONO = "ui-monospace, Menlo, Consolas, 'Courier New', monospace";

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ---- A theme: a few things a template may change, over the same layout ----
// Fonts are ones every mail app has. A picture or a colour outside these cannot be asked for.
export const FONTS = { system: ["System", FONT], arial: ["Arial", "Arial, Helvetica, sans-serif"], georgia: ["Georgia", "Georgia, 'Times New Roman', serif"], verdana: ["Verdana", "Verdana, Geneva, sans-serif"],
  trebuchet: ["Trebuchet", "'Trebuchet MS', Helvetica, sans-serif"], tahoma: ["Tahoma", "Tahoma, Geneva, sans-serif"], times: ["Times", "'Times New Roman', Times, serif"], courier: ["Courier", "'Courier New', Courier, monospace"] };
export const THEME = { accent: C.accent, background: C.bg, width: 660, font: "system", header: true, footer: true };
const HEX = /^#[0-9a-f]{6}$/i;
export function cleanTheme(t) {
  const width = Math.round(Number(t?.width));
  return { accent: HEX.test(t?.accent || "") ? t.accent.toLowerCase() : THEME.accent, background: HEX.test(t?.background || "") ? t.background.toLowerCase() : THEME.background, width: width >= 480 && width <= 720 ? width : THEME.width,
    font: Object.hasOwn(FONTS, t?.font || "") ? t.font : THEME.font, header: t?.header !== false, footer: t?.footer !== false };
}
const bright = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
// Works on the finished page, and only inside our own tags: everything typed was escaped before, so it holds none.
function themed(html, t) {
  const scale = t.width - 660;
  return html.replace(/<[^>]+>/g, (tag) => {
    let s = tag;
    if (t.font !== "system") s = s.replaceAll(FONT, FONTS[t.font][1]);
    if (bright(t.accent) < 0.18) s = s.replaceAll("#14161b", "#ffffff");   // words on a dark accent turn white
    if (t.background !== C.bg) s = s.replaceAll(`background:${C.bg}`, `background:${t.background}`).replaceAll(`color:${C.bg}`, `color:${t.background}`);
    if (t.accent !== C.accent) s = s.replaceAll(C.accent, t.accent);
    if (scale) s = s.replace(/width="660"/, `width="${t.width}"`).replace("width:660px", `width:${t.width}px`)
      .replace(/width="(640|572)"/, (_, n) => `width="${Number(n) + scale}"`).replace(/max-width:(640|572)px/, (_, n) => `max-width:${Number(n) + scale}px`);
    return s;
  });
}

const p = (html) => `<p style="margin:16px 0 0;font-family:${FONT};font-size:17px;line-height:1.62;color:${C.soft};">${html}</p>`;

/**
 * @param {object} o
 * @param {string} o.subject     the subject line
 * @param {string} o.preheader   the grey preview text shown next to the subject in the inbox
 * @param {string} [o.tag]       a small label above the heading, like "LOG ENTRY 001"
 * @param {string} o.heading     the big line at the top. Empty leaves it out (a reply to one person).
 * @param {string[]} o.paragraphs  body paragraphs. Plain text: each one is escaped.
 * @param {{html: string, text: string, parts?: {html: string, wide?: boolean}[]}} [o.body]  a ready-made body after the paragraphs (from md.mjs, already escaped)
 * @param {{src: string, alt: string}} [o.hero]   a picture across the top (a PNG on the site, 1280 x 571)
 * @param {{icon: string, title: string, text: string}[]} [o.steps]  three illustrated steps, side by side
 * @param {string} [o.stepsTitle]
 * @param {{title: string, items: {title: string, text: string}[]}} [o.features]  a two-column list
 * @param {{title: string, paragraphs: string[], sign: string, image?: string}} [o.note]  a personal note
 * @param {{label: string, url: string}} [o.button]
 * @param {string} [o.signoff]   a closing line under the button
 * @param {string} o.reason      why this person is getting the email
 * @param {string} [o.siteUrl]
 * @param {string} [o.unsubscribeUrl]
 * @param {object} [o.theme]     accent, background, width, font, header, footer (see cleanTheme). Left out: as designed.
 */
export function renderEmail({ subject, preheader, tag = "", heading, paragraphs = [], body, hero, steps = [], stepsTitle = "", features, note, button, signoff = "", reason, siteUrl = "https://flexmywork.com", unsubscribeUrl = "", theme }) {
  const look = theme ? cleanTheme(theme) : null, header = look?.header !== false, footer = look?.footer !== false;
  const text = [
    heading, "",
    ...paragraphs.flatMap((t) => [t, ""]),
    body ? body.text : "", "",
    stepsTitle, ...steps.map((s, i) => `${i + 1}. ${s.title}: ${s.text}`), "",
    features ? features.title : "", ...(features ? features.items.map((f) => `- ${f.title}: ${f.text}`) : []), "",
    note ? note.title : "", ...(note ? note.paragraphs.flatMap((t) => [t, ""]) : []), note ? note.sign : "", "",
    button ? `${button.label}: ${button.url}` : "",
    "",
    signoff, "",
    footer ? reason : "",
    unsubscribeUrl ? `Choose which emails you get, or unsubscribe: ${unsubscribeUrl}` : "",
    footer ? "Flexmywork · admin@flexmywork.com" : "",
  ].filter((l, i, a) => l !== "" || a[i - 1] !== "").join("\n");

  const DOTS = [C.accent, "#1fa59c", "#f2b705"];
  const label = (t) => `<div style="font-family:${MONO};font-size:11px;font-weight:bold;letter-spacing:0.16em;text-transform:uppercase;color:${C.muted};">${esc(t)}</div>`;
  const rule = `<tr><td style="padding:34px 44px 0;" class="px"><div style="border-top:1px solid ${C.line};font-size:0;line-height:0;">&nbsp;</div></td></tr>`;

  const stepCols = steps.map((s, i) => `
              <td class="col" width="${Math.floor(100 / steps.length)}%" valign="top" style="padding:0 ${i === steps.length - 1 ? 0 : 18}px 0 0;font-family:${FONT};">
                <img src="${esc(s.icon)}" width="56" height="56" alt="" style="display:block;border:0;width:56px;height:56px;" />
                <div style="font-size:16px;font-weight:bold;color:${C.ink};line-height:1.3;padding-top:12px;">${esc(s.title)}</div>
                <div style="font-size:14.5px;color:${C.soft};line-height:1.5;padding-top:4px;">${esc(s.text)}</div>
              </td>`).join("");

  const featureRows = [];
  if (features) for (let i = 0; i < features.items.length; i += 2) {
    const cell = (f, n, last) => f ? `
              <td class="col" width="50%" valign="top" style="padding:0 ${last ? 0 : 18}px 18px 0;font-family:${FONT};">
                <table role="presentation" cellpadding="0" cellspacing="0"><tr>
                  <td valign="top" style="padding:6px 12px 0 0;"><div style="width:10px;height:10px;border-radius:10px;background:${DOTS[n % DOTS.length]};font-size:0;line-height:0;">&nbsp;</div></td>
                  <td valign="top"><div style="font-size:15.5px;font-weight:bold;color:${C.ink};line-height:1.35;">${esc(f.title)}</div><div style="font-size:14.5px;color:${C.soft};line-height:1.5;padding-top:2px;">${esc(f.text)}</div></td>
                </tr></table>
              </td>` : `<td class="col" width="50%"></td>`;
    featureRows.push(`<tr>${cell(features.items[i], i, false)}${cell(features.items[i + 1], i + 1, true)}</tr>`);
  }

  // The body goes in the text column. A piece marked wide (a wide picture) gets a row of its own, out to the rim of the card.
  const column = (html) => (html ? `<tr><td class="px" style="padding:2px 44px 0;">${html}</td></tr>` : "");
  const pieces = body?.parts || (body ? [{ html: body.html }] : []);
  const bodyRows = column(paragraphs.map((t) => p(esc(t))).join("") + (pieces[0] && !pieces[0].wide ? pieces[0].html : ""))
    + pieces.slice(pieces[0] && !pieces[0].wide ? 1 : 0).map((x) => (x.wide ? `<tr><td style="padding:0 10px;">${x.html}</td></tr>` : column(x.html))).join("");

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta name="color-scheme" content="light only" />
<meta name="supported-color-schemes" content="light only" />
<title>${esc(subject)}</title>
<style>
  @media (max-width: 620px) {
    .col { display: block !important; width: 100% !important; padding: 0 0 22px 0 !important; }
    .px { padding-left: 24px !important; padding-right: 24px !important; }
    .h1 { font-size: 32px !important; }
    .hide-s { display: none !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background:${C.bg};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.bg};font-size:1px;line-height:1px;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.bg};table-layout:fixed;">
  <tr><td align="center" style="padding:28px 12px 44px;">
    <table role="presentation" width="660" cellpadding="0" cellspacing="0" style="width:660px;max-width:100%;">
      ${header ? `<tr><td style="padding:0 8px 18px;font-family:${FONT};">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
          <td valign="middle"><a href="${esc(siteUrl)}" style="text-decoration:none;color:${C.ink};"><img src="${esc(siteUrl)}/logo/mark-128.png" width="28" height="28" alt="" style="vertical-align:middle;border:0;width:28px;height:28px;" /><span style="font-size:20px;font-weight:bold;letter-spacing:-0.02em;color:${C.ink};vertical-align:middle;padding-left:6px;">flexmywork</span></a></td>
          <td valign="middle" align="right" style="font-family:${MONO};font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:${C.muted};">Log it. Remember it.</td>
        </tr></table>
      </td></tr>` : ""}
      <tr><td style="background:${C.card};border-radius:28px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          ${hero ? `<tr><td style="padding:10px 10px 0;line-height:0;font-size:0;"><img src="${esc(hero.src)}" width="640" alt="${esc(hero.alt)}" style="display:block;border:0;width:100%;max-width:640px;height:auto;border-radius:20px;" /></td></tr>` : ""}
          <tr><td class="px" style="padding:36px 44px 0;">
            ${tag ? `<div style="font-family:${MONO};font-size:11px;font-weight:bold;letter-spacing:0.16em;text-transform:uppercase;color:${C.accent};padding-bottom:12px;">${esc(tag)}</div>` : ""}
            ${heading ? `<h1 class="h1" style="margin:0;font-family:${FONT};font-size:42px;line-height:1.05;font-weight:800;letter-spacing:-0.035em;color:${C.ink};">${esc(heading)}</h1>` : ""}
          </td></tr>
          ${bodyRows}
          ${steps.length ? `${rule}<tr><td class="px" style="padding:30px 44px 0;">
            ${stepsTitle ? label(stepsTitle) : ""}
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:18px;"><tr>${stepCols}</tr></table>
          </td></tr>` : ""}
          ${features ? `${rule}<tr><td class="px" style="padding:30px 44px 0;">
            ${label(features.title)}
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:18px;">${featureRows.join("")}</table>
          </td></tr>` : ""}
          ${note ? `<tr><td class="px" style="padding:${features ? 16 : 34}px 44px 0;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff3e6;border-radius:22px;"><tr>
              <td valign="top" style="padding:28px 8px 26px 30px;font-family:Georgia, 'Times New Roman', serif;">
                <div style="font-family:${MONO};font-size:11px;font-weight:bold;letter-spacing:0.16em;text-transform:uppercase;color:${C.accent};">${esc(note.title)}</div>
                ${note.paragraphs.map((t) => `<p style="margin:12px 0 0;font-size:17px;line-height:1.6;font-style:italic;color:${C.ink};">${esc(t)}</p>`).join("")}
                <p style="margin:16px 0 0;font-family:${MONO};font-size:11.5px;letter-spacing:0.12em;text-transform:uppercase;color:${C.soft};">${esc(note.sign)}</p>
              </td>
              ${note.image ? `<td class="hide-s" width="132" valign="bottom" style="padding:20px 22px 18px 6px;"><img src="${esc(note.image)}" width="96" alt="Flexa, a small orange pencil, waving" style="display:block;border:0;width:96px;height:auto;" /></td>` : ""}
            </tr></table>
          </td></tr>` : ""}
          ${button ? `<tr><td class="px" align="center" style="padding:34px 44px 0;">
            <table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:999px;background:${C.ink};">
              <a href="${esc(button.url)}" style="display:inline-block;padding:16px 34px;font-family:${FONT};font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:999px;">${esc(button.label)} &rarr;</a>
            </td></tr></table>
            ${signoff ? `<p style="margin:16px 0 0;font-family:${FONT};font-size:14px;line-height:1.55;color:${C.muted};">${esc(signoff)}</p>` : ""}
          </td></tr>` : ""}
          <tr><td style="padding:40px 0 0;font-size:0;line-height:0;">&nbsp;</td></tr>
        </table>
      </td></tr>
      <tr><td align="center" style="padding:22px 24px 0;font-family:${FONT};font-size:12.5px;line-height:1.65;color:${C.muted};">
        ${footer ? esc(reason) : ""}
        ${unsubscribeUrl ? `<a href="${esc(unsubscribeUrl)}" style="color:${C.ink};text-decoration:underline;">Choose which emails you get, or unsubscribe</a>, any time.` : ""}
        ${footer ? "<br />Flexmywork &middot; admin@flexmywork.com" : ""}
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;
  return { subject, html: look ? themed(html, look) : html, text };
}
