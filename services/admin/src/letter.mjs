// A letter from the owner: plain, as if typed in a mailbox. No logo, no card, no banner, and signed with the
// owner's own name. The name is typed in the console and kept in the row `#owner`, never in this repository.
import { mdEmail, mdText } from "../../api/src/emails/md.mjs";
import { bad, FROM, line, ok, row, save } from "./kit.mjs";

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
/** Kinds of template that are written by a person to a person. */
export const PERSONAL = ["one-to-one", "outreach"];

export async function owner() { const r = await row("#owner"); return { name: r?.name || "", line: r?.line || "" }; }
export const ownerRead = async () => ok({ owner: await owner() });
export async function ownerWrite(body) {
  const name = line(body.name, 60).replace(/[<>"@,;:\\[\](){}*_`]/g, "").trim();
  if (name.length < 2) return bad("Write the name you sign with.");
  await save("#owner", { name, line: line(body.line, 100).replace(/[{}]/g, ""), updatedAt: new Date().toISOString() });
  return ownerRead();
}
/** `{me}` in the words is the owner's first name. */
export const meField = (o) => (o.name ? { me: o.name.split(" ")[0] } : {});
export const needsName = (text) => (/\{me\}/.test(text) ? "Write the name you sign with first, under Email settings." : "");
/** Who the letter is from, as a mailbox shows it: a person, at our one address. */
export const fromOwner = (o) => (o.name ? `"${o.name} from Flexmywork" <${FROM.match(/<([^>]+)>/)?.[1] || FROM}>` : FROM);

/** `text` is the writer's Markdown with its fields already filled in. */
export function drawLetter({ subject, text, owner: o, reason, unsubscribeUrl = "" }) {
  const sign = [o.name, o.line].filter(Boolean);
  const small = `font-family:${FONT};font-size:12px;line-height:1.6;color:#6f6b64;`;
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#ffffff;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="table-layout:fixed;"><tr><td style="padding:20px 16px 32px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:100%;"><tr><td style="font-family:${FONT};font-size:16px;line-height:1.6;color:#17181c;">
${mdEmail(text)}
${sign.length ? `<p style="margin:22px 0 0;font-family:${FONT};font-size:16px;line-height:1.5;color:#17181c;">${esc(sign[0])}${sign[1] ? `<br /><span style="color:#6f6b64;font-size:14px;">${esc(sign[1])}</span>` : ""}</p>` : ""}
<p style="margin:34px 0 0;${small}">${esc(reason)}${unsubscribeUrl ? ` <a href="${esc(unsubscribeUrl)}" style="color:#6f6b64;">Unsubscribe</a>` : ""}</p>
</td></tr></table></td></tr></table></body></html>`;
  return { subject, html, text: [mdText(text).trim(), "", ...sign, "", reason, unsubscribeUrl ? `Unsubscribe: ${unsubscribeUrl}` : ""].join("\n").trim() + "\n" };
}
