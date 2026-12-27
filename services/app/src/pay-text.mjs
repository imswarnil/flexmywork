// Reads the pay that a job posting states, by fixed rules. Only a range that is plainly pay counts: two amounts with a currency, how
// often it is paid, and a word like "salary" close by. Anything unsure is left out, since a wrong figure is worse than none.
const CUR = { "us$": "USD", "a$": "AUD", "c$": "CAD", "ca$": "CAD", "nz$": "NZD", "s$": "SGD", "$": "$", "£": "GBP", "€": "EUR", "₹": "INR", rs: "INR", "rs.": "INR" };
const CODES = ["USD", "GBP", "EUR", "INR", "CAD", "AUD", "NZD", "SGD", "CHF", "SEK", "NOK", "DKK", "PLN", "CZK", "ZAR", "BRL", "MXN", "ILS", "JPY"];
const SIGN = `US\\$|CA\\$|NZ\\$|A\\$|C\\$|S\\$|\\$|£|€|₹|Rs\\.?|(?:${CODES.join("|")})(?![A-Za-z])`, NUM = "\\d[\\d,.]*\\d|\\d", UNIT = "lakhs?|lacs?|lpa|lac|crores?|cr|k";
const RANGE = new RegExp(`(?:(${SIGN})\\s?)?(${NUM})\\s?(${UNIT})?(?![A-Za-z%])\\s*(?:(?:${CODES.join("|")})\\s*)?(?:-|–|—|to)\\s*(?:(${SIGN})\\s?)?(${NUM})\\s?(${UNIT})?(?![A-Za-z%\\d])(?:\\s*(${CODES.join("|")})(?![A-Za-z]))?`, "gi");
const PAY = /\b(salary|salaries|pay|compensation|remuneration|wages?|ctc|package|base)\b/i;
const PER = [["hour", /\b(per hour|an hour|hourly|\/ ?h(ou)?r)\b|\/ ?h(ou)?r/i], ["month", /\b(per month|a month|monthly|pcm)\b|\/ ?month/i], ["year", /\b(per year|a year|yearly|per annum|annual(ly|ized)?|p\.?a\.?|lpa)\b|\/ ?y(ea)?r/i]];
const code = (s) => (s ? CUR[s.toLowerCase()] || s.toUpperCase() : "");
const TIMES = { k: 1e3, lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5, lpa: 1e5, crore: 1e7, crores: 1e7, cr: 1e7 };

function amount(text, unit) {
  // 120,000 and 12,00,000 and 120.000: marks between thousands. 12.5: a decimal
  const plain = /^\d{1,3}([.,]\d{2,3})*[.,]\d{3}$/.test(text) ? text.replace(/[.,]/g, "") : text.replace(/,/g, "");
  const n = Number(plain);
  return Number.isFinite(n) ? n * (TIMES[(unit || "").toLowerCase()] || 1) : NaN;
}
/** { currency, per, low, high, quote } or null. `currency` is "$" when the posting does not say whose dollar. */
export function statedPay(text) {
  const all = String(text || "").slice(0, 40000).replace(/\s+/g, " ");
  for (const m of all.matchAll(RANGE)) {
    const [whole, before, a, unitA, middle, b, unitB, after] = m, unit = unitB || unitA;
    let currency = code(before) || code(middle) || code(after);
    if (currency === "$" && after) currency = code(after);
    if (!currency && /^(lpa|lakhs?|lacs?|crores?|cr)$/i.test(unit || "")) currency = "INR";   // words used for rupees
    if (!currency) continue;
    const near = all.slice(Math.max(0, m.index - 160), m.index + whole.length + 60), tail = all.slice(m.index, m.index + whole.length + 40), head = all.slice(Math.max(0, m.index - 80), m.index);
    if (!PAY.test(near)) continue;
    const per = /lpa/i.test(unit || "") ? "year" : (PER.find(([, re]) => re.test(tail)) || PER.find(([, re]) => re.test(head)))?.[0];
    const low = amount(a, unitA || unitB), high = amount(b, unitB || unitA);
    if (!per || !(low > 0) || !(high >= low) || high > low * 6) continue;
    const from = Math.max(all.lastIndexOf(". ", m.index) + 2, m.index - 90, 0), quote = all.slice(from === 1 ? 0 : from, m.index + whole.length + 40).trim();
    return { currency, per, low, high, quote: quote.slice(0, 180) };
  }
  return null;
}
