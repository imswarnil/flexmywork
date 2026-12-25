// Every limit of the app API, in one place. Each keeps one person from running up the bill and keeps
// the service fast for everyone else. Later these move to a LIMITS row per plan (docs/architecture.md).
export const LIMITS = {
  bodyBytes: 16 * 1024,     // one request
  entryText: 2000,          // characters in one entry
  tags: 10, tagLength: 32,
  links: 5, linkLength: 300,
  project: 80,
  name: 80, headline: 160,
  entriesPerDay: 100,       // new entries per person per day (UTC); edits are not counted
  page: 50,                 // entries in one answer
};
