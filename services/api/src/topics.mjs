// What a person can choose to get, and how we group people. Used by the API, the preferences page
// (through the API) and scripts/newsletter.mjs. Add a topic here and it appears everywhere.

// Topics: the kinds of email a person can turn on or off themselves.
export const TOPICS = {
  product: { label: "Product updates", about: "What shipped, about once a month." },
  launch: { label: "Launch and early access", about: "The day you can sign in, and invitations before it." },
  tips: { label: "Tips and stories", about: "Short notes on keeping a work log that pays off." },
};
export const ALL_TOPICS = Object.keys(TOPICS);
export const cleanTopics = (list) => [...new Set((Array.isArray(list) ? list : []).filter((t) => ALL_TOPICS.includes(t)))];

// Segments: labels we put on a person, never chosen by them. They say who someone is, so an email
// can go to one group only. "waitlist" joined before launch; "wall" pinned a note; "player" saved a
// score. Later: "user" (has an account), "github" (connected GitHub), and so on.
export const SEGMENTS = ["waitlist", "wall", "player", "user"];
