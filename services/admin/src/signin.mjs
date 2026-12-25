// The email that carries the sign-in code. Every sign-in needs the password and a code sent by email;
// the sign-in service (the Cognito user pool) sends that email itself, from the subject and message kept
// in the pool's sign-in settings (infra/create-signin.sh set them first). The message may be plain text
// or HTML, and must hold {####}: that is where the service puts the code.
//
// Saving changes the pool's sign-in settings. That call replaces all of them at once, so it is done as
// read everything, change the two fields, write everything back: nothing else is left out. A message
// without {####} is refused, because nobody could sign in with it. This function's role may read and set
// these settings on our one pool and nothing else there. The token and group are checked in handler.mjs.
import { CognitoIdentityProviderClient, GetUserPoolMfaConfigCommand, SetUserPoolMfaConfigCommand } from "@aws-sdk/client-cognito-identity-provider";
import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";

const POOL = process.env.POOL_ID || "ap-south-1_UdlcFcDxy";
const FROM = process.env.FROM_EMAIL || "Flexmywork <admin@flexmywork.com>";
const CODE = "{####}", SAMPLE_CODE = "482913", MAX_MESSAGE = 20000, MAX_SUBJECT = 140;
export const DEFAULT = { subject: "Your Flexmywork sign-in code", message: "Your Flexmywork sign-in code is {####}" };
const SETTINGS = ["MfaConfiguration", "SmsMfaConfiguration", "SoftwareTokenMfaConfiguration", "EmailMfaConfiguration", "WebAuthnConfiguration"];   // everything the write call takes

const json = (statusCode, obj) => ({ statusCode, headers: { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" }, body: JSON.stringify(obj) });
const bad = (error) => json(400, { ok: false, error });
const text = (v, max) => String(v ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim().slice(0, max + 1);
const isHtml = (m) => /<[a-zA-Z!][^>]*>/.test(m);
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
/** The message as the person gets it, with a made-up code. Plain text is shown as plain text. */
export const preview = (message) => { const m = message.split(CODE).join(SAMPLE_CODE); return isHtml(message) ? m : `<body style="margin:0;padding:28px;font:15px/1.6 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#14161a;white-space:pre-wrap">${esc(m)}</body>`; };

/** What to check before a save: the sentence that says what is wrong, or "". */
export function problem(subject, message) {
  if (subject.length < 1 || subject.length > MAX_SUBJECT) return `The subject needs 1 to ${MAX_SUBJECT} characters.`;
  if (message.length > MAX_MESSAGE) return `The message can be ${MAX_MESSAGE} characters at most.`;
  if (message.split(CODE).length !== 2) return `The message must hold ${CODE} once. That is where the code goes: without it nobody can sign in.`;
  if (/<script|<iframe|\son\w+\s*=|javascript:/i.test(message)) return "No scripts in an email. Mail apps remove them, and some refuse the whole email.";
  return "";
}
const shape = (c) => ({ subject: c.EmailMfaConfiguration?.Subject || DEFAULT.subject, message: c.EmailMfaConfiguration?.Message || DEFAULT.message });

/** `client` is passed by tests only. */
export const makeSignin = ({ client = new CognitoIdentityProviderClient({}), mail = new SESv2Client({}) } = {}) => {
  const read = () => client.send(new GetUserPoolMfaConfigCommand({ UserPoolId: POOL }));
  const view = (c) => { const v = shape(c); return { ok: true, ...v, html: preview(v.message), original: DEFAULT, isOriginal: v.subject === DEFAULT.subject && v.message === DEFAULT.message, placeholder: CODE, sampleCode: SAMPLE_CODE, byEmail: !!c.EmailMfaConfiguration, limits: { subject: MAX_SUBJECT, message: MAX_MESSAGE } }; };
  return {
    signinRead: async () => json(200, view(await read())),
    /** { subject, message } or { reset: true }. */
    signinWrite: async (body) => {
      const subject = body.reset === true ? DEFAULT.subject : text(body.subject, MAX_SUBJECT).replace(/\n/g, " "), message = body.reset === true ? DEFAULT.message : text(body.message, MAX_MESSAGE);
      const wrong = problem(subject, message);
      if (wrong) return bad(wrong);
      const now = await read();
      if (!now.EmailMfaConfiguration) return bad("The sign-in code is not sent by email in this pool, so there is no email to change.");
      // this route never loosens sign-in: it only works while the emailed code is required, and leaves it required
      if (now.MfaConfiguration !== "ON") return bad("The emailed code is not required in this pool right now, so this page will not change its settings.");
      // every setting as it was read, and only the two fields changed
      const next = { UserPoolId: POOL };
      for (const k of SETTINGS) if (now[k] !== undefined) next[k] = now[k];
      next.EmailMfaConfiguration = { ...now.EmailMfaConfiguration, Subject: subject, Message: message };
      await client.send(new SetUserPoolMfaConfigCommand(next));
      return json(200, view(next));
    },
    /** { subject, message } sends the words on the page, with a made-up code, to the signed-in owner only. */
    signinTest: async (body, who) => {
      const subject = text(body.subject, MAX_SUBJECT).replace(/\n/g, " "), message = text(body.message, MAX_MESSAGE), wrong = problem(subject, message);
      if (wrong) return bad(wrong);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(who?.email || "")) return bad("Your sign-in has no email address.");
      const made = message.split(CODE).join(SAMPLE_CODE);
      await mail.send(new SendEmailCommand({ FromEmailAddress: FROM, Destination: { ToAddresses: [who.email] },
        Content: { Simple: { Subject: { Data: `[Test] ${subject}`.slice(0, 160), Charset: "UTF-8" }, Body: isHtml(message) ? { Html: { Data: made, Charset: "UTF-8" } } : { Text: { Data: made, Charset: "UTF-8" } } } } }));
      return json(200, { ok: true });
    },
  };
};
export const { signinRead, signinWrite, signinTest } = makeSignin();
