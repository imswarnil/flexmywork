// Sent once, automatically, the first time an address joins the guestlist.
import { renderEmail } from "./layout.mjs";

export function renderWelcomeEmail({ siteUrl = "https://www.flexmywork.com", unsubscribeUrl = "" } = {}) {
  const art = (name) => `${siteUrl}/email/${name}.png`;
  return renderEmail({
    subject: "You're in. Welcome to Flexmywork",
    preheader: "Your ticket is inside. Here is the idea, and what happens next.",
    hero: { src: art("welcome"), alt: "A newcomer and a small robot wave beside a ticket that says: Guestlist. You're in." },
    tag: "Log entry 001",
    heading: "You're on the list.",
    paragraphs: [
      "Thank you for signing up. That makes you entry number one in a log I hope you will keep for years.",
      "I am building Flexmywork because I forgot most of my own career by the time I had to write it down. The fix is small: write what you did, a minute a day. Everything else is built from that.",
    ],
    stepsTitle: "How it will work",
    steps: [
      { icon: art("step-log"), title: "You log your work", text: "What you shipped, fixed or learned today. One minute." },
      { icon: art("step-ai"), title: "AI reads your log", text: "It is the memory of you. It finds things; it never invents them." },
      { icon: art("step-resume"), title: "It tailors what you need", text: "A résumé matched to the job, built only from real work." },
    ],
    button: { label: "See the idea", url: siteUrl },
    signoff: "The first version opens on 1 January 2027. I will write when it does, and only when something is worth showing.",
    reason: "You are getting this because you joined the list at flexmywork.com.",
    siteUrl,
    unsubscribeUrl,
  });
}
