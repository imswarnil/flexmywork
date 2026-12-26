// What a person can cost us at the very most, against what their plan brings in. The rule: when someone uses
// everything their plan allows, every single day, three quarters of the price is still ours after AWS and the
// payment fees. Raise a limit too far and this fails. Prices: AWS's public price list for Mumbai (ap-south-1),
// read on 26 December 2026; free allowances are left out. Fees: Dodo Payments, the dearest case.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PLANS } from "../src/plan-limits.mjs";
import { LIMITS } from "../src/limits.mjs";

const { prices } = JSON.parse(readFileSync(new URL("../../../packages/shared/pricing.json", import.meta.url), "utf8"));
const GB = 1024 ** 3, DAYS = 30;
const AWS = {
  call: 0.0000002, second: 0.5 * 0.0000133334,   // one call of a function; one second of 512 MB on ARM
  read: 0.0000001425, write: 0.00000071,          // DynamoDB: a read of 8 KB (not the strong kind), a write of 1 KB
  row: 0.285 + 0.228, file: 0.025,                // a GB a month: a row with its backup, a file
  out: 0.1093,                                    // a GB sent to a person
  edge: 0.0000012,                                // one request at CloudFront
  signIn: 0.015, email: 0.0001, embed: 0.02 / 1e6,   // a person a month; one email; one token
};
const call = ({ seconds = 0.2, reads = 6, writes = 2 } = {}) => AWS.call + AWS.edge + seconds * AWS.second + reads * AWS.read + writes * AWS.write;

/** Everything a plan allows, every day of a month. */
export function most(plan) {
  const p = PLANS[plan];
  return AWS.signIn
    + 1000 * DAYS * call()                                                                  // a thousand calls a day from the app itself
    + p.claudeCalls * DAYS * call({ seconds: 0.6, reads: (LIMITS.searchScan * 1024) / 8192, writes: 2 })   // each one searches the whole log
    + p.siteQuestions * call({ reads: 40 }) + p.siteQuestions * AWS.email
    + (p.fileBytes / GB) * (AWS.file + 2 * AWS.out)                                         // kept, and all of it downloaded twice
    + 0.05 * AWS.row                                                                        // 50 MB of rows: years of writing
    + LIMITS.embedsPerDay * DAYS * 100 * AWS.embed + LIMITS.mailsPerDay * DAYS * AWS.email;
}
// 4% + 0.5% for a subscription + 1.5% for a card from abroad, and a fixed part for each payment
const fee = (price, fixed) => price * 0.06 + fixed;
const RUPEES = 92;   // to a dollar, on the careful side
const kept = (price, fixed, months) => (price - fee(price, fixed) - months * most("pro")) / price;

test("Pro used to the last drop still leaves three quarters of its price", () => {
  const all = {
    "US$ a month": kept(prices.monthly.usd, 0.4, 1), "US$ a year": kept(prices.yearly.usd, 0.4, 12),
    "₹ a month": kept(prices.monthly.inr / RUPEES, 0.15, 1), "₹ a year": kept(prices.yearly.inr / RUPEES, 0.15, 12),
  };
  if (process.env.SHOW) console.log({ mostPro: most("pro"), mostFree: most("free"), ...all });
  for (const [what, share] of Object.entries(all)) assert.ok(share >= 0.75, `${what}: ${(share * 100).toFixed(1)}% is left`);
});

test("one Pro payment covers at least ten free people who use everything", () => {
  assert.ok(prices.monthly.usd - fee(prices.monthly.usd, 0.4) - most("pro") >= 10 * most("free"), `a free person can cost ${most("free").toFixed(3)}`);
});
