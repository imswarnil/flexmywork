// One layout for every email we send, so the welcome note and later product updates look alike.
// Email-safe HTML: tables, inline styles, system fonts (web fonts do not load in most mail apps).
export const C = { bg: "#f6f4ee", card: "#ffffff", ink: "#14161a", soft: "#4a4e57", muted: "#7b7f88", accent: "#ff5a1f", line: "#dedad0" };
const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const p = (html) => `<p style="margin:16px 0 0;font-family:${FONT};font-size:16px;line-height:1.6;color:${C.soft};">${html}</p>`;

/**
 * @param {object} o
 * @param {string} o.subject     the subject line
 * @param {string} o.preheader   the grey preview text shown next to the subject in the inbox
 * @param {string} o.heading     the big line at the top
 * @param {string[]} o.paragraphs  body paragraphs. Plain text: each one is escaped.
 * @param {{label: string, url: string}} [o.button]
 * @param {string} o.reason      why this person is getting the email
 * @param {string} [o.unsubscribeUrl]
 */
export function renderEmail({ subject, preheader, heading, paragraphs, button, reason, unsubscribeUrl = "" }) {
  const text = [
    heading, "",
    ...paragraphs.flatMap((t) => [t, ""]),
    button ? `${button.label}: ${button.url}` : "",
    "",
    reason,
    unsubscribeUrl ? `Unsubscribe: ${unsubscribeUrl}` : "",
    "Flexmywork · admin@flexmywork.com",
  ].filter((l, i, a) => l !== "" || a[i - 1] !== "").join("\n");

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta name="color-scheme" content="light only" />
<title>${esc(subject)}</title>
</head>
<body style="margin:0;padding:0;background:${C.bg};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.bg};font-size:1px;line-height:1px;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.bg};">
  <tr><td align="center" style="padding:40px 16px;">
    <table role="presentation" width="520" cellpadding="0" cellspacing="0" style="width:520px;max-width:100%;background:${C.card};border:1px solid ${C.line};border-radius:16px;">
      <tr><td style="padding:36px 36px 8px;">
        <div style="font-family:${FONT};font-size:20px;font-weight:bold;letter-spacing:-0.01em;color:${C.ink};">flexmywork<span style="color:${C.accent};">.</span></div>
      </td></tr>
      <tr><td style="padding:12px 36px 0;">
        <h1 style="margin:0;font-family:${FONT};font-size:30px;line-height:1.15;font-weight:bold;letter-spacing:-0.02em;color:${C.ink};">${esc(heading)}</h1>
      </td></tr>
      <tr><td style="padding:0 36px;">${paragraphs.map((t) => p(esc(t))).join("")}</td></tr>
      ${button ? `<tr><td style="padding:28px 36px 4px;">
        <table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:12px;background:${C.ink};">
          <a href="${esc(button.url)}" style="display:inline-block;padding:13px 26px;font-family:${FONT};font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:12px;">${esc(button.label)} &rarr;</a>
        </td></tr></table>
      </td></tr>` : ""}
      <tr><td style="padding:28px 36px 32px;">
        <hr style="border:none;border-top:1px solid ${C.line};margin:0 0 16px;" />
        <p style="margin:0;font-family:${FONT};font-size:12.5px;line-height:1.6;color:${C.muted};">
          ${esc(reason)}
          ${unsubscribeUrl ? `<a href="${esc(unsubscribeUrl)}" style="color:${C.ink};text-decoration:underline;">Unsubscribe</a> any time.` : ""}
          <br />Flexmywork &middot; admin@flexmywork.com
        </p>
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;
  return { subject, html, text };
}
