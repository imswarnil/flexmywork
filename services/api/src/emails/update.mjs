// A product update, sent by hand with scripts/newsletter.mjs. Copy this file to start a new one.
import { renderEmail } from "./layout.mjs";
import { mdBody } from "./md.mjs";

// Who gets it: only people who chose this topic (see ../topics.mjs).
export const topic = "product";

// `edit` holds words changed in the admin console (row `#email#update`); empty fields keep the words below.
// `body` is Markdown from the console's writer; an older row has `paragraphs`, a list of plain ones.
export function updateParts({ siteUrl = "https://flexmywork.com", unsubscribeUrl = "" } = {}) {
  return {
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
  };
}
export function renderUpdateEmail({ siteUrl = "https://flexmywork.com", unsubscribeUrl = "", edit } = {}) {
  const base = updateParts({ siteUrl, unsubscribeUrl }), e = edit || {};
  const lines = Array.isArray(e.paragraphs) ? e.paragraphs.filter(Boolean) : [];
  return renderEmail({ ...base, subject: e.subject || base.subject, preheader: e.preheader || base.preheader, heading: e.heading || base.heading,
    ...(typeof e.body === "string" && e.body.trim() ? { paragraphs: [], body: mdBody(e.body) } : { paragraphs: lines.length ? lines : base.paragraphs }), button: { ...base.button, label: e.buttonLabel || base.button.label } });
}
