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
// can go to one group only. The API sets the first three by itself; the rest are set by hand
// (scripts/newsletter.mjs label) or, later, by the product when the thing happens.
export const SEGMENTS = {
  waitlist: "joined before launch",
  wall: "pinned a note on the wall",
  player: "saved a typing score",
  user: "has an account",
  github: "connected GitHub",
  selfhost: "runs their own copy",
  contributor: "sent a pull request or a good bug report",
  paid: "pays for the hosted version",
};
export const ALL_SEGMENTS = Object.keys(SEGMENTS);
