// What each plan may keep and use, in one place. Change a number here, deploy the app API, and the server
// and the app both follow (the app reads them from `GET billing`). The prices are in packages/shared/pricing.json.
//
// The rules, whatever the numbers:
//   - The work log is never behind payment. Writing, reading, search, export and removing are the same for everyone.
//   - Nothing a person already has is hidden or deleted when they are over a limit. They can read, change,
//     export and remove all of it. They only cannot add one more.
//   - What a plan may use, all of it, every day, must leave three quarters of its price (test/cost.test.mjs).
//     Credits count there at their full cost already, though nothing uses them yet (CREDITS_OPEN).
//   - Nothing is enforced unless the function's setting PLAN_LIMITS is `on`.
// Reading a person's plan and the refusals are in plan-gate.mjs. This file has no imports, so the billing
// function uses it too.
const MB = 1024 * 1024;

export const PLANS = {
  // pagesRead: job links and careers pages we open for them, a month. siteQuestions: asked by visitors of their
  // website, a month. claudeCalls: requests from Claude and other tools, a day. credits: a month, for later.
  free: { resumes: 1, imports: 1, fileBytes: 10 * MB, dreamRoles: 1, pagesRead: 10, siteQuestions: 5, claudeCalls: 5, credits: 0 },
  plus: { resumes: 3, imports: 2, fileBytes: 100 * MB, dreamRoles: 3, pagesRead: 40, siteQuestions: 50, claudeCalls: 25, credits: 20 },
  pro: { resumes: 10, imports: 5, fileBytes: 500 * MB, dreamRoles: 10, pagesRead: 150, siteQuestions: 150, claudeCalls: 100, credits: 60 },
};
/** From small to large. A step to the right is an upgrade. */
export const ORDER = ["free", "plus", "pro"];
export const NAME = { free: "Free", plus: "Plus", pro: "Pro" };
/** The word kept in a PLAN row for each paid plan. Pro was the only one at first, and was written `premium`. */
export const STORED = { free: "free", plus: "plus", pro: "premium" };
const READ = { plus: "plus", premium: "pro" };
/**
 * Credits are for help that asks a language model. Nothing asks one yet, so nothing uses them. Whatever is built
 * must charge at least one credit for each started CREDIT_USD of what the model costs us, whichever model it is:
 * the prices are worked out with that.
 */
export const CREDITS_OPEN = false, CREDIT_USD = 0.005;

const size = (bytes) => (bytes >= 1024 * MB ? `${bytes / (1024 * MB)} GB` : `${Math.round(bytes / MB)} MB`);
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
/** Each limit in words: `what` for the table in the app, `has(n)` for a refusal. */
export const WORDS = {
  resumes: { what: "Resumes you keep", has: (n) => many(n, "saved resume") },
  imports: { what: "Resumes read from a file, a month", has: (n) => `${many(n, "resume")} read from a file a month` },
  fileBytes: { what: "Space for files", has: (n) => `${size(n)} for files` },
  dreamRoles: { what: "Dream roles you follow", has: (n) => many(n, "dream role") },
  pagesRead: { what: "Job and careers pages we read, a month", has: (n) => `${many(n, "job or careers page")} read for you a month` },
  siteQuestions: { what: "Questions on your website, a month", has: (n) => `${many(n, "question")} a month on your website` },
  claudeCalls: { what: "Requests from Claude and other tools, a day", has: (n) => `${many(n, "request")} a day from Claude and other tools` },
  credits: { what: "Credits, a month", has: (n) => `${many(n, "credit")} a month` },
};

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
