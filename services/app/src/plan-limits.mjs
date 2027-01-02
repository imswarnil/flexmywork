// What each plan may keep and use, in one place. Change a number here, deploy the app API, and the server
// and the app both follow (the app reads them from `GET billing`). The prices are in packages/shared/pricing.json.
//
// The rules, whatever the numbers:
//   - The work log is never behind payment. Writing, reading, search, export and removing are the same for everyone.
//   - Nothing a person already has is hidden or deleted when they are over a limit. They can read, change,
//     export and remove all of it. They only cannot add one more. The exception is saved chats with the log
//     (chats.mjs): a new chat past the number lets the oldest go, one that is not used goes after `chatDays`, and on
//     a smaller plan the oldest ones too many go 30 days later, with the day shown beside each. The entries they
//     quoted, and everything else a person made, are never touched.
//     Practice interviews (interview.mjs) go the same way after `chatDays`; the newest ten are kept on every plan.
//   - What a plan may use, all of it, every day, must leave 60% of its price, credits included (test/cost.test.mjs).
//   - Credits are the one number that always holds, also while the limits are off: a language model costs money.
//   - Nothing is enforced unless the function's setting PLAN_LIMITS is `on`.
// Reading a person's plan and the refusals are in plan-gate.mjs. This file has no imports, so the billing
// function uses it too.
const MB = 1024 * 1024;

export const PLANS = {
  // alerts: roles we look for again each day the app is opened. pagesRead: job links and careers pages we open for them, a month. siteQuestions: asked by visitors of their
  // website, a month. claudeCalls: requests from Claude and other tools, a day. credits: help with writing, a month.
  // chats: with the log, kept at once. chatMessages: questions in one of them. chatDays: how long an unused one is kept.
  free: { resumes: 3, imports: 1, fileBytes: 10 * MB, dreamRoles: 3, alerts: 1, pagesRead: 20, siteQuestions: 5, claudeCalls: 50, chats: 3, chatMessages: 10, chatDays: 30, credits: 20 },
  plus: { resumes: 10, imports: 2, fileBytes: 100 * MB, dreamRoles: 8, alerts: 3, pagesRead: 80, siteQuestions: 40, claudeCalls: 60, chats: 30, chatMessages: 60, chatDays: 180, credits: 330 },
  pro: { resumes: 20, imports: 5, fileBytes: 500 * MB, dreamRoles: 15, alerts: 6, pagesRead: 150, siteQuestions: 100, claudeCalls: 100, chats: 200, chatMessages: 200, chatDays: 365, credits: 800 },
};
/** How many days old a followed company's list may be before opening the app reads it again. Each reading is one of the plan's pages. */
export const OPENINGS_EVERY = { free: 7, plus: 3, pro: 3 };
/** From small to large. A step to the right is an upgrade. */
export const ORDER = ["free", "plus", "pro"];
export const NAME = { free: "Free", plus: "Plus", pro: "Pro" };
/** The word kept in a PLAN row for each paid plan. Pro was the only one at first, and was written `premium`. */
export const STORED = { free: "free", plus: "plus", pro: "premium" };
const READ = { plus: "plus", premium: "pro" };
/**
 * Credits pay for help that asks a language model (writer.mjs). A job takes one credit for each started CREDIT_USD of
 * what the model costs us, whichever model it was: tidying a line is one to three credits, fitting a resume to a job up to 17.
 */
export const CREDIT_USD = 0.001;

const size = (bytes) => (bytes >= 1024 * MB ? `${bytes / (1024 * MB)} GB` : `${Math.round(bytes / MB)} MB`);
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
/** Each limit in words: `what` for the table in the app, `has(n)` for a refusal. */
export const WORDS = {
  resumes: { what: "Resumes you keep", has: (n) => many(n, "saved resume") },
  imports: { what: "Resumes read from a file, a month", has: (n) => `${many(n, "resume")} read from a file a month` },
  fileBytes: { what: "Space for files", has: (n) => `${size(n)} for files` },
  dreamRoles: { what: "Companies you follow for openings", has: (n) => many(n, "followed company", "followed companies") },
  alerts: { what: "Job alerts you keep", has: (n) => many(n, "job alert") },
  pagesRead: { what: "Job and careers pages we read, a month", has: (n) => `${many(n, "job or careers page")} read for you a month` },
  siteQuestions: { what: "Questions on your website, a month", has: (n) => `${many(n, "question")} a month on your website` },
  claudeCalls: { what: "Requests from Claude and other tools, a day", has: (n) => `${many(n, "request")} a day from Claude and other tools` },
  chats: { what: "Chats with your log you keep", has: (n) => many(n, "saved chat") },
  chatMessages: { what: "Questions in one chat", has: (n) => `${many(n, "question")} in one chat` },
  chatDays: { what: "Days an unused chat is kept", has: (n) => `${many(n, "day")} for an unused chat` },
  credits: { what: "Credits for help with writing, a month", has: (n) => `${many(n, "credit")} for help with writing a month` },
};

/** Days the questions of a chat may outlive it, so that using a chat does not write all of them again each time (chats.mjs). */
export const chatSpare = (days) => Math.max(7, Math.round(days / 12));

export const limitsOn = () => process.env.PLAN_LIMITS === "on";
const time = (v) => Date.parse(v ?? "") || 0;

/**
 * What the PLAN row in flexmywork-billing means today (services/DATA.md). No row is the free plan.
 *   by "owner": given by us, until `periodEnd` when it has one.
 *   by "dodo":  paid for. It counts until `until`, which holds the paid time and the few days of grace after
 *               a payment that did not go through. A row from the other environment (a test card) never counts.
 */
export function planOf(row, now = Date.now(), env = process.env.BILLING_ENVIRONMENT || "test_mode") {
  const by = row?.by === "owner" ? "owner" : row?.by === "dodo" ? "dodo" : "", wants = Object.hasOwn(READ, row?.plan ?? "") ? READ[row.plan] : "";
  const on = !!wants && (by === "owner" ? !row.periodEnd || time(row.periodEnd) > now : by === "dodo" && row.env === env && time(row.until) > now);
  const paid = by === "dodo" && row.env === env;
  return {
    plan: on ? wants : "free", by: on ? by : "",
    state: by === "owner" ? (on ? "given" : "none") : paid ? (wants && !on ? "ended" : row.state || "none") : "none",
    period: paid ? row.period || "" : "", periodEnd: (on || paid) && row.periodEnd ? row.periodEnd : "",
    until: paid && on ? row.until || "" : "", renews: paid && row.renews === true,
    /** a smaller plan, or the other way to pay, that starts when the paid time ends */
    next: paid && on && row.renews === true && row.next ? { plan: READ[row.next.plan] || "", period: row.next.period, at: row.next.at || "" } : null,
    canManage: !!row?.customerId && row.env === env,
    /** a subscription at the payment service that will still charge, now or later */
    charging: row?.live === true && row.env === env && row.renews === true,
  };
}
