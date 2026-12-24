// Sent once, automatically, the first time an address joins the guestlist.
import { renderEmail } from "./layout.mjs";

export function renderWelcomeEmail({ siteUrl = "https://www.flexmywork.com", unsubscribeUrl = "" } = {}) {
  return renderEmail({
    subject: "You are on the Flexmywork list",
    preheader: "A work log that becomes your proof. Here is what happens next.",
    heading: "You are on the list.",
    paragraphs: [
      "Thank you for signing up. I am building Flexmywork because I forgot most of my own career by the time I had to write it down.",
      "The idea is small: write down what you did, a minute a day. When you need a résumé, an appraisal note or a plan for your next role, it is built from that log, and nothing in it is invented.",
      "The first version opens on 1 January 2027. I will write when it does, and now and then when something worth showing is built. Nothing else.",
    ],
    button: { label: "See the idea", url: siteUrl },
    reason: "You are getting this because you joined the list at flexmywork.com.",
    unsubscribeUrl,
  });
}
