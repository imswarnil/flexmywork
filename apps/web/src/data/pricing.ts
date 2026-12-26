// Prices, plans and the questions about them, in words. The numbers live in packages/shared/pricing.json,
// which the app reads too. The pricing page, the homepage questions and the two llms files use this file.
import data from '../../../../packages/shared/pricing.json';

/** Can Pro be bought? Until then every page says that it opens after launch. */
export const OPEN = data.open;
const { monthly, yearly } = data.prices;
const usd = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;
const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;
export const PRICE = {
  monthly: usd(monthly.usd), yearly: usd(yearly.usd), yearlyAMonth: usd(yearly.usd / 12),
  monthlyInr: inr(monthly.inr), yearlyInr: inr(yearly.inr),
  saved: `${Math.round((1 - yearly.usd / 12 / monthly.usd) * 100)}%`,
};
export const PRICE_LINE = `Pro costs ${PRICE.monthly} a month, or ${PRICE.yearly} a year, before tax. In India it is ${PRICE.monthlyInr} a month, or ${PRICE.yearlyInr} a year.`;

const { free, pro } = data.limits;
const space = (mb: number) => (mb >= 1024 ? `${mb / 1024} GB` : `${mb} MB`);
const n = (x: number) => x.toLocaleString('en-US');
type Cell = string | boolean;
/** The table: what, on Free, on Pro. True is a tick. */
export const TABLE: { title: string; rows: [string, Cell, Cell][] }[] = [
  { title: 'Always yours, on both', rows: [
    ['Your whole work log, with no limit on how far back', true, true],
    ['Companies, projects, skills and goals', true, true],
    ['Search, and asking your own log', true, true],
    ['Export everything in one file', true, true],
    ['Delete your account and everything in it', true, true],
  ] },
  { title: 'What Pro raises', rows: [
    ['Resumes you keep', n(free.resumes), n(pro.resumes)],
    ['Resumes read from a file, a month', n(free.imports), n(pro.imports)],
    ['Space for documents and pictures', space(free.fileMB), space(pro.fileMB)],
    ['Dream roles you follow', n(free.dreamRoles), n(pro.dreamRoles)],
    ['Your own website', true, true],
    ['Questions people can ask on it, a month', n(free.siteQuestions), n(pro.siteQuestions)],
    ['Requests from Claude and other tools, a day', n(free.claudeCalls), n(pro.claudeCalls)],
  ] },
];
export const PLANS = [
  { name: 'Free', line: 'The whole work log, for as long as you like.', points: ['Every entry you ever write', `${free.resumes} resume to keep`, `${space(free.fileMB)} for documents`, 'Your own website', 'Export at any time'] },
  { name: 'Pro', line: 'For when you are looking, or always ready to.', points: [`${pro.resumes} resumes, one for each kind of job`, `${space(pro.fileMB)} for documents`, `${pro.dreamRoles} dream roles to follow`, `${n(pro.siteQuestions)} questions a month on your website`, `${n(pro.claudeCalls)} requests a day from Claude`] },
];

const when = OPEN ? '' : 'Pro is not open yet. ';
export const QUESTIONS: { q: string; a: string }[] = [
  { q: 'Can I buy Pro today?', a: OPEN ? 'Yes. Open Plan and billing in the app.' : 'No. Flexmywork opens on 1 January 2027 with the free plan, and Pro opens after that. The prices here are the ones we plan to start with. Nobody can pay us anything yet.' },
  { q: 'What happens if I go over a limit?', a: 'You cannot add one more, and that is all. Nothing you already have is hidden or deleted. You can still open it, change it, export it and remove it.' },
  { q: 'Can I cancel?', a: `${when}You will cancel from the app, without writing to anyone. You keep Pro until the end of the time you paid for, and then you are on the free plan with everything still there.` },
  { q: 'Can I get my money back?', a: 'Yes, within 7 days of a payment. Write to us and we give it back in full. After that a payment is not returned, but you can cancel at any time so that there is no next one.' },
  { q: 'Is tax included?', a: 'No. Where a sales tax such as GST or VAT applies, it is added at checkout, and you see the full amount before you pay.' },
  { q: 'Who takes the payment?', a: 'Dodo Payments. It is the seller of record: it sells you the plan for us, takes the payment, handles the tax and sends the receipt, so its name is on your statement. We never see or keep your card number.' },
  { q: 'What do you do with my data if I stop paying?', a: 'Nothing changes. Your log, documents and resumes stay in your account, and you can export or delete them on the free plan too. We do not sell your data on either plan.' },
  { q: 'Is there a price for India or for students?', a: `In India Pro costs ${PRICE.monthlyInr} a month or ${PRICE.yearlyInr} a year. There is no student price yet. The free plan has the whole work log, and that is the part that matters most while you study.` },
  { q: 'Can I run it myself instead?', a: 'Yes. The code is open source under the MIT licence. If you host it yourself, there is nothing to pay us.' },
];
