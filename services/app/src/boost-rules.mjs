// The rules of the project board, in one file that the app API, the billing function (its copy is packed in by
// services/billing/pack.mjs) and the admin API read. The numbers are shown from packages/shared/boost.json:
// change both, a test fails when they differ. The rules in words are on flexmywork.com/projects and in docs/payments.md.
//   - The board runs from Monday 00:00 to Sunday 24:00, UTC. Then it starts again at nothing.
//   - A project's place is the sum of the boosts paid for it and confirmed in that week. The same sum: who paid first.
//   - A boost counts in the week in which we hear that it is paid. Money given back is taken off.
//   - Rupees are turned into dollars at one fixed rate, set by hand here and shown on the board.
export const BOOST = { usd: { min: 2, max: 500 }, inr: { min: 99, max: 45000 }, inrPerUsd: 90 };
/** The pictures a card can have: names in packages/shared/project-marks.json. */
export const MARKS = ["code", "terminal", "globe", "smartphone", "database", "bar-chart-2", "edit-3", "cpu", "shield", "shopping-cart", "heart", "book-open", "music", "camera", "map", "package", "users", "tool", "zap", "star"];

const DAY = 86400000;
/** The week a moment is in, by the date of its Monday in UTC. */
export function weekOf(ms = Date.now()) {
  const midnight = Math.floor(ms / DAY) * DAY;
  return new Date(midnight - ((new Date(midnight).getUTCDay() + 6) % 7) * DAY).toISOString().slice(0, 10);
}
export const weekBefore = (week) => new Date(Date.parse(`${week}T00:00:00Z`) - 7 * DAY).toISOString().slice(0, 10);
/** The moment a week is over. */
export const weekEnds = (week) => new Date(Date.parse(`${week}T00:00:00Z`) + 7 * DAY).toISOString();

/** What an amount is worth on the board, in US cents, or 0 when it is not one we take. Whole numbers only. */
export function centsOf(amount, currency) {
  const c = currency === "USD" ? BOOST.usd : currency === "INR" ? BOOST.inr : null;
  if (!c || !Number.isInteger(amount) || amount < c.min || amount > c.max) return 0;
  return currency === "USD" ? amount * 100 : Math.round((amount * 100) / BOOST.inrPerUsd);
}

/**
 * Who stands where: rows of one week, { project, cents, at }, as [{ project, cents, first }], the largest sum
 * first. `env` leaves out what was paid in the other mode: a test card never counts on a live board.
 */
export function standing(rows, env) {
  const sums = new Map();
  for (const r of rows) {
    if (!(r.cents > 0) || (env && r.env !== env)) continue;
    const s = sums.get(r.project) || { project: r.project, cents: 0, first: r.at };
    s.cents += r.cents; if (r.at < s.first) s.first = r.at;
    sums.set(r.project, s);
  }
  return [...sums.values()].sort((a, b) => b.cents - a.cents || (a.first < b.first ? -1 : a.first > b.first ? 1 : 0) || (a.project < b.project ? -1 : 1));
}
