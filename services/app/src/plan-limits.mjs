// What each plan may keep and use, in one place. Change a number here, deploy the app API, and the server
// and the app both follow (the app reads them from `GET billing`). The prices are in packages/shared/pricing.json.
//
// The rules, whatever the numbers:
//   - The work log is never behind payment. Writing, reading, search, export and removing are the same for everyone.
//   - Nothing a person already has is hidden or deleted when they are over a limit. They can read, change,
//     export and remove all of it. They only cannot add one more.
//   - What a plan may use, all of it, every day, must leave three quarters of its price (test/cost.test.mjs).
//   - Nothing is enforced unless the function's setting PLAN_LIMITS is `on`.
// Reading a person's plan and the refusals are in plan-gate.mjs. This file has no imports, so the billing
// function uses it too.
const MB = 1024 * 1024;

export const PLANS = {
  //                  resumes kept | imports a month | all files        | dream roles | questions a month from people | requests a day
  //                               |                 |                  |             | who visit their website       | from Claude
  free: { resumes: 1, imports: 1, fileBytes: 25 * MB, dreamRoles: 1, siteQuestions: 10, claudeCalls: 10 },
  pro: { resumes: 10, imports: 5, fileBytes: 500 * MB, dreamRoles: 10, siteQuestions: 200, claudeCalls: 200 },
};

const size = (bytes) => (bytes >= 1024 * MB ? `${bytes / (1024 * MB)} GB` : `${Math.round(bytes / MB)} MB`);
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
/** Each limit in words: `what` for the table in the app, `has(n)` for a refusal. */
export const WORDS = {
  resumes: { what: "Resumes you keep", has: (n) => many(n, "saved resume") },
  imports: { what: "Resumes read from a file, a month", has: (n) => `${many(n, "resume")} read from a file a month` },
  fileBytes: { what: "Space for files", has: (n) => `${size(n)} for files` },
  dreamRoles: { what: "Dream roles you follow", has: (n) => many(n, "dream role") },
  siteQuestions: { what: "Questions on your website, a month", has: (n) => `${many(n, "question")} a month on your website` },
  claudeCalls: { what: "Requests from Claude and other tools, a day", has: (n) => `${many(n, "request")} a day from Claude and other tools` },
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
  const by = row?.by === "owner" ? "owner" : row?.by === "dodo" ? "dodo" : "", wants = row?.plan === "premium";
  const pro = wants && (by === "owner" ? !row.periodEnd || time(row.periodEnd) > now : by === "dodo" && row.env === env && time(row.until) > now);
  const paid = by === "dodo" && row.env === env;
  return {
    plan: pro ? "pro" : "free", by: pro ? by : "",
    state: by === "owner" ? (pro ? "given" : "none") : paid ? (wants && !pro ? "ended" : row.state || "none") : "none",
    period: paid ? row.period || "" : "", periodEnd: (pro || paid) && row.periodEnd ? row.periodEnd : "",
    until: paid && pro ? row.until || "" : "", renews: paid && row.renews === true,
    canManage: !!row?.customerId && row.env === env,
    /** a subscription at the payment service that will still charge, now or later */
    charging: row?.live === true && row.env === env && row.renews === true,
  };
}
