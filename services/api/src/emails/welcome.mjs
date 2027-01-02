// Sent once, automatically, the first time an address joins the guestlist.
import { renderEmail } from "./layout.mjs";
import { mdBody } from "./md.mjs";

// `edit` holds the words changed in the admin console (subject, preheader, heading, body, noteParagraphs).
// `body` is Markdown from the console's writer (md.mjs reads it); a row saved before the writer has
// `paragraphs`, a list of plain ones. Anything left empty there keeps the words written below.
export function welcomeParts({ siteUrl = "https://flexmywork.com", unsubscribeUrl = "" } = {}) {
  const art = (name) => `${siteUrl}/email/${name}.png`;
  return {
    subject: "You're in. Welcome to Flexmywork",
    preheader: "Your ticket is inside, with the idea, what is planned and a note from the founder.",
    hero: { src: art("welcome"), alt: "A newcomer and a small robot wave beside a ticket that says: Guestlist. You're in." },
    tag: "Log entry 001",
    heading: "You're on the list.",
    paragraphs: [
      "Thank you for signing up. That makes this entry number one in a log I hope you will keep for years.",
      "Flexmywork is one place for a person who works. You write down what you did, a minute a day. Later, we find it and shape it into whatever you need. Nothing is invented, because it only reads what you wrote.",
    ],
    stepsTitle: "How it works",
    steps: [
      { icon: art("step-log"), title: "You log your work", text: "What you shipped, fixed or learned today. One minute." },
      { icon: art("step-ai"), title: "We remember it", text: "Your log is our memory of you. We find things; we never make them up." },
      { icon: art("step-resume"), title: "It tailors what you need", text: "A resume for that job, notes for your appraisal, a plan for what to learn." },
    ],
    features: {
      title: "What is planned",
      items: [
        { title: "A daily work log", text: "Dated entries with tags and links. Fast enough to keep up." },
        { title: "Logging from GitHub", text: "Connect it once and every push becomes an entry." },
        { title: "A resume for each job", text: "Paste a job description. It pulls the entries that match." },
        { title: "What to learn next", text: "It reads your history, spots the gaps and suggests the next skill." },
        { title: "A page to show your work", text: "Your projects, with the real work behind them." },
        { title: "A home for the paperwork", text: "Offer letters, certificates, appraisals. Upload once, find in seconds." },
      ],
    },
    note: {
      title: "A note from the founder",
      paragraphs: [
        "Eight years of work. Dashboards, automations, fixes at two in the morning. When I sat down to update my resume, I could remember about three of them.",
        "So I am building the tool I kept wishing for, for myself first. I have no idea if it will work. If it does, it is yours too.",
      ],
      sign: "The founder, Flexmywork",
      image: art("flexa"),
    },
    button: { label: "See the idea", url: siteUrl },
    signoff: "The first version is opening now, one account at a time. I will write when yours is ready, and only when something is worth showing.",
    reason: "You are getting this because you joined the list at flexmywork.com.",
    siteUrl,
    unsubscribeUrl,
  };
}

const lines = (v) => (Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean) : []);
export function renderWelcomeEmail({ siteUrl = "https://flexmywork.com", unsubscribeUrl = "", edit } = {}) {
  const base = welcomeParts({ siteUrl, unsubscribeUrl }), e = edit || {};
  return renderEmail({
    ...base, subject: e.subject || base.subject, preheader: e.preheader || base.preheader, heading: e.heading || base.heading,
    ...(typeof e.body === "string" && e.body.trim() ? { paragraphs: [], body: mdBody(e.body) } : { paragraphs: lines(e.paragraphs).length ? lines(e.paragraphs) : base.paragraphs }),
    note: { ...base.note, paragraphs: lines(e.noteParagraphs).length ? lines(e.noteParagraphs) : base.note.paragraphs },
  });
}
