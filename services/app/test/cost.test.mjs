// What a person can cost us at the very most, against what their plan brings in. The rule: when someone uses
// everything their plan allows, every single day, 60% of the price is still ours after AWS and the
// payment fees. Raise a limit too far and this fails. Prices: AWS's public price list for Mumbai (ap-south-1),
// read on 26 December 2026; free allowances are left out. Fees: Dodo Payments, the dearest case.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CREDIT_USD, PLANS, chatSpare } from "../src/plan-limits.mjs";
import { LIMITS } from "../src/limits.mjs";
import { creditsFor, mostOf } from "../src/writer.mjs";
import { priceOf } from "../src/model.mjs";
import { WORDS } from "../src/sitewords.mjs";
import { TASKS } from "../src/writer-tasks.mjs";

const { prices } = JSON.parse(readFileSync(new URL("../../../packages/shared/pricing.json", import.meta.url), "utf8"));
const GB = 1024 ** 3, DAYS = 30;
const AWS = {
  call: 0.0000002, second: 0.5 * 0.0000133334,   // one call of a function; one second of 512 MB on ARM
  read: 0.0000001425, write: 0.00000071,          // DynamoDB: a read of 8 KB (not the strong kind), a write of 1 KB
  row: 0.285 + 0.228, file: 0.025,                // a GB a month: a row with its backup, a file
  out: 0.1093,                                    // a GB sent to a person
  edge: 0.0000012,                                // one request at CloudFront
  signIn: 0.015, email: 0.0001, embed: 0.024 / 1e6,   // a person a month; one email; one token
};
const call = ({ seconds = 0.2, reads = 6, writes = 2 } = {}) => AWS.call + AWS.edge + seconds * AWS.second + reads * AWS.read + writes * AWS.write;

/** Everything a plan allows, every day of a month. */
export function most(plan) {
  const p = PLANS[plan];
  return AWS.signIn
    + 600 * DAYS * call()                                                                   // calls a day from the app itself: a walk through ten pages makes about 12, and it keeps what it read (lib/reads.ts)
    // each search reads the whole log: the app's and a tool's come out of one number a day, and a tool's other calls are taken to be as dear
    + Math.max(p.claudeCalls, LIMITS.searchesPerDay) * DAYS * call({ seconds: 0.6, reads: (LIMITS.searchScan * 1024) / 8192, writes: 2 })
    + p.siteQuestions * call({ reads: 40 }) + p.siteQuestions * AWS.email
    + p.siteQuestions * creditsFor(priceOf(WORDS.size, WORDS.sent, WORDS.most)) * CREDIT_USD   // each answered in words (sitewords.mjs)
    // every alert asked every day, a few in one call that reads the person's log once; each is a row of about 35 KB written again
    + Math.ceil(p.alerts / LIMITS.alertsAtOnce) * DAYS * call({ seconds: 5, reads: 110 }) + p.alerts * DAYS * 36 * AWS.write
    + p.pagesRead * call({ seconds: 6, writes: 4 })                                                // a slow page each time
    // every credit, each as a call of its own that waits for the model, and the answers we could not use and paid for ourselves
    + p.credits * (CREDIT_USD + call({ seconds: 3, reads: 60, writes: 6 })) + LIMITS.writerMisses * Math.max(...Object.keys(TASKS).map(mostOf)) * CREDIT_USD
    + (p.fileBytes / GB) * (AWS.file + 2 * AWS.out)                                         // kept, and all of it downloaded twice
    + 0.05 * AWS.row                                                                        // 50 MB of rows: years of writing
    // every chat full, about 1 KB a question, all of them kept in use: their rows are written again once in every `chatSpare` days
    + p.chats * p.chatMessages * ((1024 / GB) * AWS.row + (DAYS / chatSpare(p.chatDays)) * AWS.write)
    // practice interviews: as many answers as a day allows, each as long as one gets and written with what it follows on from
    + LIMITS.interviewAnswersPerDay * DAYS * Math.ceil((LIMITS.interviewAnswer * 1.5) / 1024) * AWS.write + LIMITS.interviews * 80 * (1024 / GB) * AWS.row
    // the search over everything a tool asks for (memory.mjs): its rows read with each request, and the day's new pieces written, dropped and sent at their full length
    + p.claudeCalls * DAYS * Math.ceil((LIMITS.memoryPieces * 750) / 8192) * AWS.read + LIMITS.memoryPerDay * DAYS * (2 * AWS.write + (LIMITS.memoryText / 4) * AWS.embed)
    + (LIMITS.embedsPerDay - LIMITS.memoryPerDay) * DAYS * 100 * AWS.embed + LIMITS.mailsPerDay * DAYS * AWS.email;
}
// 4% + 0.5% for a subscription + 1.5% for a card from abroad, and a fixed part for each payment
const fee = (price, fixed) => price * 0.06 + fixed;
const RUPEES = 92;   // to a dollar, on the careful side
const kept = (plan, price, fixed, months) => (price - fee(price, fixed) - months * most(plan)) / price;

for (const plan of ["plus", "pro"]) test(`${plan} used to the last drop, credits too, still leaves 60% of its price`, () => {
  const { monthly, yearly } = prices[plan];
  const all = {
    "US$ a month": kept(plan, monthly.usd, 0.4, 1), "US$ a year": kept(plan, yearly.usd, 0.4, 12),
    "₹ a month": kept(plan, monthly.inr / RUPEES, 0.15, 1), "₹ a year": kept(plan, yearly.inr / RUPEES, 0.15, 12),
  };
  if (process.env.SHOW) console.log({ plan, most: most(plan), free: most("free"), ...all });
  for (const [what, share] of Object.entries(all)) assert.ok(share >= 0.6, `${what}: ${(share * 100).toFixed(1)}% is left`);
});

test("one payment covers free people who use everything: seven by Plus, fifteen by Pro", () => {
  for (const [plan, n] of [["plus", 7], ["pro", 15]]) { const p = prices[plan].monthly.usd; assert.ok(p - fee(p, 0.4) - most(plan) >= n * most("free"), `${plan}: a free person can cost ${most("free").toFixed(3)}`); }
});

test("a larger plan is never smaller in anything, and costs more", () => {
  for (const what of Object.keys(PLANS.free)) assert.ok(PLANS.free[what] <= PLANS.plus[what] && PLANS.plus[what] < PLANS.pro[what], what);
  for (const period of ["monthly", "yearly"]) for (const c of ["usd", "inr"]) assert.ok(prices.plus[period][c] < prices.pro[period][c]);
  for (const p of ["plus", "pro"]) for (const c of ["usd", "inr"]) assert.ok(prices[p].yearly[c] < 12 * prices[p].monthly[c]);
});
