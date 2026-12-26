// The one email the app API can send: "there is an answer" to someone who wrote on a public page. Plain
// text, the same words every time, and a link. It holds no word of the talk and nothing the reader typed,
// so nobody can use it to send their own words to a stranger. The person's email address is not in it.
//
// The right to send is a policy of its own on the function's role, put there by infra/switch-sitechat-mail.sh
// and only from this one address. Until that has run (SITECHAT_MAIL is not "on") nothing here is called.
export const FROM = "Flexmywork <admin@flexmywork.com>";
const SITE = "https://app.flexmywork.com";

/** A name in a subject line: one line, no address or link in it. */
const plain = (name) => String(name || "").replace(/[\p{C}<>"]/gu, " ").replace(/\S*(?:\/\/|www\.|@)\S*/gi, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "The person you wrote to";

export function letter({ name, handle, secret }) {
  const who = plain(name), link = `${SITE}/p/${handle}#talk=${secret}`;
  return { subject: `${who} answered you`, text: [
    `${who} answered the message you left on their page.`, "",
    "Read it and write back here:", link, "",
    "This link is private: whoever has it can read the talk. Keep it to yourself.",
    "To get no more of these emails, open the link and press \"Do not email me about this talk\".", "",
    "If you did not write to them, someone typed your address by mistake. You can ignore this.",
    "Please do not answer this email: it does not reach them.", "",
    "Flexmywork, https://flexmywork.com",
  ].join("\n") };
}

let client;
export async function sendLetter({ to, ...what }) {
  const { SESv2Client, SendEmailCommand } = await import("@aws-sdk/client-sesv2");   // part of the Lambda runtime
  client ||= new SESv2Client({});
  const { subject, text } = letter(what);
  await client.send(new SendEmailCommand({ FromEmailAddress: FROM, Destination: { ToAddresses: [to] },
    Content: { Simple: { Subject: { Data: subject, Charset: "UTF-8" }, Body: { Text: { Data: text, Charset: "UTF-8" } } } } }));
}
