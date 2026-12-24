// Welcome email for new waitlist subscribers.
// Email-safe HTML (tables + inline styles). Web fonts don't render reliably in
// mail clients, so we use system serif/sans that echo Fraunces + Plus Jakarta Sans,
// with the site's warm-paper + evergreen palette.

const C = {
  bg: "#f6f4ee",
  card: "#ffffff",
  ink: "#14161a",
  inkSoft: "#4a4e57",
  muted: "#7b7f88",
  accent: "#ff5a1f",
  accentInk: "#14161a",
  line: "#dedad0",
};
const SERIF = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"; // headings: same grotesque feel as the site
const SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export function renderWelcomeEmail({ siteUrl = "https://www.flexmywork.com", unsubscribeUrl = "" } = {}) {
  const subject = "You're on the Flexmywork list";
  const preheader = "A daily work journal that quietly becomes your résumé and next career move.";

  const text = [
    "You're on the list.",
    "",
    "Thanks for joining the Flexmywork early-access waitlist.",
    "",
    "Flexmywork is a 60-second daily note of what you did, learned and shipped —",
    "that quietly becomes your résumé, portfolio and next career move.",
    "",
    "We'll send occasional product updates and the changelog. No spam.",
    "",
    `Visit: ${siteUrl}`,
    unsubscribeUrl ? `Unsubscribe: ${unsubscribeUrl}` : "",
    "",
    "— Flexmywork · admin@flexmywork.com",
  ].filter(Boolean).join("\n");

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta name="color-scheme" content="light only" />
<title>${subject}</title>
</head>
<body style="margin:0;padding:0;background:${C.bg};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.bg};font-size:1px;line-height:1px;">${preheader}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.bg};">
  <tr>
    <td align="center" style="padding:40px 16px;">
      <table role="presentation" width="520" cellpadding="0" cellspacing="0" style="width:520px;max-width:100%;background:${C.card};border:1px solid ${C.line};border-radius:16px;">
        <tr>
          <td style="padding:36px 36px 8px;">
            <div style="font-family:${SERIF};font-size:20px;font-weight:bold;letter-spacing:-0.01em;color:${C.ink};">flexmywork</div>
          </td>
        </tr>
        <tr>
          <td style="padding:12px 36px 0;">
            <h1 style="margin:0;font-family:${SERIF};font-size:30px;line-height:1.15;font-weight:bold;letter-spacing:-0.02em;color:${C.ink};">You're on the list.</h1>
          </td>
        </tr>
        <tr>
          <td style="padding:16px 36px 0;">
            <p style="margin:0;font-family:${SANS};font-size:16px;line-height:1.6;color:${C.inkSoft};">
              Thanks for joining the early-access waitlist. <strong style="color:${C.ink};">Flexmywork</strong> is a
              60-second daily note of what you did, learned and shipped — that quietly becomes your
              résumé, portfolio and next career move.
            </p>
            <p style="margin:16px 0 0;font-family:${SANS};font-size:16px;line-height:1.6;color:${C.inkSoft};">
              We'll send occasional product updates and the changelog as we build in the open. That's it — no spam.
            </p>
          </td>
        </tr>
        <tr>
          <td style="padding:28px 36px 4px;">
            <table role="presentation" cellpadding="0" cellspacing="0">
              <tr>
                <td style="border-radius:12px;background:${C.accent};">
                  <a href="${siteUrl}" style="display:inline-block;padding:13px 26px;font-family:${SANS};font-size:15px;font-weight:bold;color:${C.accentInk};text-decoration:none;border-radius:12px;">Visit flexmywork.com →</a>
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding:28px 36px 32px;">
            <hr style="border:none;border-top:1px solid ${C.line};margin:0 0 16px;" />
            <p style="margin:0;font-family:${SANS};font-size:12.5px;line-height:1.6;color:${C.muted};">
              You're getting this because you joined the waitlist at flexmywork.com.
              ${unsubscribeUrl ? `<a href="${unsubscribeUrl}" style="color:${C.ink};text-decoration:underline;">Unsubscribe</a> any time.` : ""}
              <br />© ${new Date().getFullYear()} Flexmywork · admin@flexmywork.com
            </p>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;

  return { subject, html, text };
}
