// Writing to one person from the console, from admin@flexmywork.com. The token and group are checked in
// handler.mjs. This is for a real letter to someone we know, so there is no way to send it to many: a daily
// limit stands guard, because the same sending address carries the sign-in codes.
import { cleanTheme, renderEmail } from "../../api/src/emails/layout.mjs";
import { mdBody } from "../../api/src/emails/md.mjs";
import { drawLetter, fromOwner, meField, needsName, owner, PERSONAL } from "./letter.mjs";
import { isDnc } from "./leads.mjs";
import { getTemplate, personFields } from "./templates.mjs";
import { ensureRow, one, personKey } from "./users.mjs";
import { bad, day, deliver, emailStopped, EMAIL_RE, fill, gone, leaveLink, line, no, noteMail, ok, row, save, SITE, words } from "./kit.mjs";

const A_DAY = 50;
const reasonFor = (p) => (p.account || p.accountId ? "You are getting this because you have an account at flexmywork.com." : p.status === "active" ? "You are getting this because you joined the list at flexmywork.com." : "You are getting this because you wrote to us at flexmywork.com.");
async function build(body, who) {
  const email = personKey(body.email), p = email && await one(email, who);
  if (!p) return { out: bad("Unknown person.") };
  const t = body.template ? await getTemplate(body.template) : null;
  if (body.template && !t) return { out: bad("Unknown template.") };
  // "letter" is how a person writes: plain, and signed. "designed" is our card with the logo, or the template's own look
  const o = await owner(), values = { ...personFields(p), ...meField(o) }, subject = line(fill(line(body.subject, 150) || t?.subject || "", values), 150), text = fill(words(body.body, 20000) || t?.body || "", values);
  const look = body.look === "designed" || (!body.look && t && !PERSONAL.includes(t.kind)) ? "designed" : "letter";
  const reason = reasonFor(p), unsubscribeUrl = p.status === "active" && p.raw?.token && body.personal !== true ? leaveLink(p.raw) : "";
  const mail = look === "letter" ? drawLetter({ subject: subject || "Flexmywork", text, owner: o, reason, unsubscribeUrl })
    : renderEmail({ subject: subject || "Flexmywork", preheader: line(fill(t?.preheader || "", values), 200) || subject, heading: line(fill(t?.heading || "", values), 120), paragraphs: [], body: mdBody(text), ...(t ? { theme: cleanTheme(t.theme) } : {}), reason, siteUrl: SITE, unsubscribeUrl });
  return { p, t, subject, text, mail, from: look === "letter" ? fromOwner(o) : undefined, unnamed: needsName(`${subject} ${text}`) };
}
async function stopFor(p, body) {
  if (await emailStopped()) return "All email is stopped. Start it under Email first.";
  if (await isDnc({ email: p.email })) return "They asked us not to write to them.";
  if (p.status === "unsubscribed" && body.personal !== true) return "They unsubscribed. Write only if this is a personal answer to them.";
  return "";
}
export async function personEmailPreview(body, who) {
  const b = await build(body, who);
  return b.out || ok({ subject: b.subject, html: b.mail.html, warning: b.unnamed || await stopFor(b.p, body) });
}
export async function personEmail(body, who) {
  const b = await build(body, who);
  if (b.out) return b.out;
  if (b.subject.length < 2) return bad("Give the email a subject.");
  if (b.text.trim().length < 2) return bad("Write the email first.");
  if (b.unnamed) return no(b.unnamed);
  const key = `#sent#${day()}`;
  if (body.test === true) {
    if (!EMAIL_RE.test(who?.email || "")) return bad("Your sign-in has no email address.");
    await deliver(who.email, { ...b.mail, subject: `[Test] ${b.mail.subject}`.slice(0, 160) }, "", b.from);
    return ok({ at: new Date().toISOString(), left: Math.max(0, A_DAY - ((await row(key))?.n || 0)) });
  }
  const stop = await stopFor(b.p, body);
  if (stop) return no(stop);
  let n;
  try { n = (await save(key, { expiresAt: Math.floor(Date.now() / 1000) + 2 * 86400 }, { add: { n: 1 }, when: "attribute_not_exists(#n) OR #n < :max", names: { "#n": "n" }, values: { ":max": A_DAY } })).n; }
  catch (err) { if (gone(err)) return no(`That is ${A_DAY} emails today, the most we send by hand in a day.`); throw err; }
  await deliver(b.p.email, b.mail, b.p.status === "active" && b.p.raw?.token && body.personal !== true ? leaveLink(b.p.raw) : "", b.from);
  if (!b.p.raw) await ensureRow(b.p.email, b.p.accountMade);
  const at = await noteMail(b.p.email, { subject: b.subject, kind: "one-to-one", text: b.text, template: b.t?.id });
  return ok({ at, left: Math.max(0, A_DAY - n) });
}
