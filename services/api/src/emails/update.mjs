// A product update, sent by hand with scripts/newsletter.mjs. Copy this file to start a new one.
import { renderEmail } from "./layout.mjs";

export function renderUpdateEmail({ siteUrl = "https://www.flexmywork.com", unsubscribeUrl = "" } = {}) {
  return renderEmail({
    subject: "Flexmywork is open",
    preheader: "The first version is live. Here is what you can do today.",
    heading: "It is open.",
    paragraphs: [
      "Write here what changed, in the same plain voice as the site.",
      "One idea per paragraph. Two or three paragraphs is plenty.",
    ],
    button: { label: "Open Flexmywork", url: siteUrl },
    reason: "You are getting this because you joined the list at flexmywork.com.",
    unsubscribeUrl,
  });
}
