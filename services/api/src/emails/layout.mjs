// One layout for every email we send, so the welcome note and later product updates look alike.
// Email-safe HTML: tables, inline styles, system fonts (web fonts do not load in most mail apps).
// Pictures are PNG files on the site, drawn by scripts/email-art.mjs (mail apps do not show SVG).
export const C = { bg: "#f6f4ee", card: "#ffffff", ink: "#14161a", soft: "#4a4e57", muted: "#7b7f88", accent: "#ff5a1f", line: "#dedad0" };
const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const MONO = "ui-monospace, Menlo, Consolas, 'Courier New', monospace";

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const p = (html) => `<p style="margin:16px 0 0;font-family:${FONT};font-size:16px;line-height:1.6;color:${C.soft};">${html}</p>`;

/**
 * @param {object} o
 * @param {string} o.subject     the subject line
 * @param {string} o.preheader   the grey preview text shown next to the subject in the inbox
 * @param {string} [o.tag]       a small label above the heading, like "LOG ENTRY 001"
 * @param {string} o.heading     the big line at the top
 * @param {string[]} o.paragraphs  body paragraphs. Plain text: each one is escaped.
 * @param {{src: string, alt: string}} [o.hero]   a picture across the top (a PNG on the site, 1120 x 500)
 * @param {{icon: string, title: string, text: string}[]} [o.steps]  a short illustrated list
 * @param {string} [o.stepsTitle]
 * @param {{label: string, url: string}} [o.button]
 * @param {string} [o.signoff]   a closing line, shown in italics
 * @param {string} o.reason      why this person is getting the email
 * @param {string} [o.siteUrl]
 * @param {string} [o.unsubscribeUrl]
 */
export function renderEmail({ subject, preheader, tag = "", heading, paragraphs, hero, steps = [], stepsTitle = "", button, signoff = "", reason, siteUrl = "https://www.flexmywork.com", unsubscribeUrl = "" }) {
  const text = [
    heading, "",
    ...paragraphs.flatMap((t) => [t, ""]),
    stepsTitle, ...steps.map((s, i) => `${i + 1}. ${s.title}: ${s.text}`), steps.length ? "" : "",
    button ? `${button.label}: ${button.url}` : "",
    "",
    signoff, "",
    reason,
    unsubscribeUrl ? `Unsubscribe: ${unsubscribeUrl}` : "",
    "Flexmywork · admin@flexmywork.com",
  ].filter((l, i, a) => l !== "" || a[i - 1] !== "").join("\n");

  const PAD = "0 34px";
  const stepRows = steps.map((s, i) => `
        <tr><td style="padding:${i ? 10 : 0}px 0 0;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.bg};border:1.5px solid ${C.ink};border-radius:14px;">
            <tr>
              <td width="72" valign="middle" style="padding:12px 0 12px 14px;"><img src="${esc(s.icon)}" width="48" height="48" alt="" style="display:block;border:0;width:48px;height:48px;" /></td>
              <td valign="middle" style="padding:12px 16px 12px 4px;font-family:${FONT};">
                <div style="font-size:15px;font-weight:bold;color:${C.ink};line-height:1.3;">${esc(s.title)}</div>
                <div style="font-size:14px;color:${C.soft};line-height:1.45;margin-top:2px;">${esc(s.text)}</div>
              </td>
            </tr>
          </table>
        </td></tr>`).join("");

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta name="color-scheme" content="light only" />
<meta name="supported-color-schemes" content="light only" />
<title>${esc(subject)}</title>
</head>
<body style="margin:0;padding:0;background:${C.bg};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.bg};font-size:1px;line-height:1px;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.bg};">
  <tr><td align="center" style="padding:32px 14px 40px;">
    <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="width:560px;max-width:100%;">
      <tr><td style="padding:0 6px 16px;font-family:${FONT};">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
          <td valign="middle"><a href="${esc(siteUrl)}" style="text-decoration:none;color:${C.ink};"><img src="${esc(siteUrl)}/logo/mark-128.png" width="26" height="26" alt="" style="vertical-align:middle;border:0;width:26px;height:26px;" /><span style="font-size:19px;font-weight:bold;letter-spacing:-0.02em;color:${C.ink};vertical-align:middle;padding-left:6px;">flexmywork</span></a></td>
          <td valign="middle" align="right" style="font-family:${MONO};font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:${C.muted};">Log it. Remember it.</td>
        </tr></table>
      </td></tr>
      <tr><td style="background:${C.accent};border-radius:22px;padding:0 0 6px 0;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.card};border:2px solid ${C.ink};border-radius:20px;border-collapse:separate;overflow:hidden;">
          ${hero ? `<tr><td style="padding:0;line-height:0;font-size:0;border-bottom:2px solid ${C.ink};"><img src="${esc(hero.src)}" width="556" alt="${esc(hero.alt)}" style="display:block;border:0;width:100%;max-width:556px;height:auto;border-radius:18px 18px 0 0;" /></td></tr>` : ""}
          <tr><td style="padding:30px 34px 0;">
            ${tag ? `<div style="display:inline-block;font-family:${MONO};font-size:11px;font-weight:bold;letter-spacing:0.14em;text-transform:uppercase;color:${C.ink};background:#ffe3d6;border:1.5px solid ${C.ink};border-radius:99px;padding:5px 12px;margin-bottom:14px;">${esc(tag)}</div>` : ""}
            <h1 style="margin:0;font-family:${FONT};font-size:34px;line-height:1.08;font-weight:800;letter-spacing:-0.03em;color:${C.ink};">${esc(heading)}</h1>
          </td></tr>
          <tr><td style="padding:${PAD};">${paragraphs.map((t) => p(esc(t))).join("")}</td></tr>
          ${steps.length ? `<tr><td style="padding:26px 34px 0;">
            ${stepsTitle ? `<div style="font-family:${MONO};font-size:11px;font-weight:bold;letter-spacing:0.14em;text-transform:uppercase;color:${C.muted};padding-bottom:10px;">${esc(stepsTitle)}</div>` : ""}
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${stepRows}</table>
          </td></tr>` : ""}
          ${button ? `<tr><td style="padding:28px 34px 0;">
            <table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:999px;background:${C.ink};border-bottom:4px solid ${C.accent};">
              <a href="${esc(button.url)}" style="display:inline-block;padding:14px 28px;font-family:${FONT};font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:999px;">${esc(button.label)} &rarr;</a>
            </td></tr></table>
          </td></tr>` : ""}
          ${signoff ? `<tr><td style="padding:24px 34px 0;font-family:Georgia, 'Times New Roman', serif;font-size:16px;font-style:italic;line-height:1.5;color:${C.ink};">${esc(signoff)}</td></tr>` : ""}
          <tr><td style="padding:26px 34px 28px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="border-top:2px dashed ${C.line};padding-top:16px;font-family:${FONT};font-size:12.5px;line-height:1.6;color:${C.muted};">
              ${esc(reason)}
              ${unsubscribeUrl ? `<a href="${esc(unsubscribeUrl)}" style="color:${C.ink};text-decoration:underline;">Unsubscribe</a> any time.` : ""}
              <br />Flexmywork &middot; admin@flexmywork.com
            </td></tr></table>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;
  return { subject, html, text };
}
