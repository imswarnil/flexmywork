// Prices, plans and the questions about them, in words. The numbers live in packages/shared/pricing.json,
// which the app reads too. The pricing page, the homepage questions and the two llms files use this file.
import data from '../../../../packages/shared/pricing.json';
import { OPENED } from './launch';

/** Can the paid plans be bought? Until then every page says that they open after launch. */
export const OPEN = data.open;
const usd = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;
const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;
const priceOf = ({ monthly, yearly }: typeof data.prices.pro) => ({
  monthly: usd(monthly.usd), yearly: usd(yearly.usd), yearlyAMonth: usd(yearly.usd / 12), monthlyInr: inr(monthly.inr), yearlyInr: inr(yearly.inr),
});
export const PRICE = { plus: priceOf(data.prices.plus), pro: priceOf(data.prices.pro) };
export const SAVED = `${Math.round((1 - data.prices.pro.yearly.usd / 12 / data.prices.pro.monthly.usd) * 100)}%`;
const said = (name: string, p: typeof PRICE.pro) => `${name} costs ${p.monthly} a month, or ${p.yearly} a year (in India ${p.monthlyInr} a month, or ${p.yearlyInr} a year)`;
export const PRICE_LINE = `${said('Plus', PRICE.plus)}. ${said('Pro', PRICE.pro)}. Prices are before tax.`;

const { free, plus, pro } = data.limits;
const space = (mb: number) => (mb >= 1024 ? `${mb / 1024} GB` : `${mb} MB`);
const n = (x: number) => x.toLocaleString('en-US');
const many = (x: number, one: string) => `${n(x)} ${one}${x === 1 ? '' : 's'}`;
type Cell = string | boolean;
const row = (what: string, key: keyof typeof free, say = n): [string, Cell, Cell, Cell] => [what, say(free[key]), say(plus[key]), say(pro[key])];
const all = (what: string): [string, Cell, Cell, Cell] => [what, true, true, true];
/** The table: what, on Free, on Plus, on Pro. True is a tick. */
export const TABLE: { title: string; rows: [string, Cell, Cell, Cell][] }[] = [
  { title: 'Always yours, on every plan', rows: [
    all('Your whole work log, with no limit on how far back'), all('Companies, projects and skills'), all('Bringing in the resume you have'), all(OPENED.ask ? 'Search, and asking your own log' : 'Search'), ...(OPENED.website ? [all('Your own website')] : []),
    all('Export everything in one file'), all('Delete your account and everything in it'),
  ] },
  { title: 'What a larger plan raises', rows: [
    row('Resumes you keep', 'resumes'), row('Resumes read from a file, a month', 'imports'), row(OPENED.documents ? 'Space for documents and pictures' : 'Space for pictures and files', 'fileMB', space), row('Companies you follow for openings', 'dreamRoles'), row('Job alerts you keep', 'alerts'),
    row('Job and careers pages we read for you, a month', 'pagesRead'), ...(OPENED.website ? [row('Questions people can ask on your website, a month', 'siteQuestions')] : []), row('Requests from Claude and other tools, a day', 'claudeCalls'),
    ...(OPENED.ask ? [row('Chats with your log you keep', 'chats'), row('Questions in one chat', 'chatMessages'), row('Days an unused chat is kept', 'chatDays')] : []),
    row(`Credits for help with writing, a month${data.creditsOpen ? '' : ' (coming later)'}`, 'credits', (x) => (x ? n(x) : 'None')),
  ] },
];
const points = (p: typeof pro) => [`${p.resumes} resumes, one for each kind of job`, `${space(p.fileMB)} for ${OPENED.documents ? 'documents' : 'pictures and files'}`, `Openings that fit you from ${p.dreamRoles} companies`, `${many(p.pagesRead, 'job page')} read for you a month`, `${many(p.alerts, 'job alert')}`, ...(OPENED.website ? [`${n(p.siteQuestions)} questions a month on your website`] : []), `${n(p.claudeCalls)} requests a day from Claude`, ...(OPENED.ask ? [`${n(p.chats)} chats with your log, ${n(p.chatMessages)} questions in each`] : []), `${n(p.credits)} credits a month${data.creditsOpen ? '' : ', when they arrive'}`];
export const PLANS = [
  { id: 'free' as const, name: 'Free', line: 'The whole work log, for as long as you like.', above: '', points: ['Every entry you ever write', `${many(free.resumes, 'resume')} to keep`, `${space(free.fileMB)} for ${OPENED.documents ? 'documents' : 'pictures and files'}`, ...(OPENED.website ? ['Your own website'] : []), 'Claude, connected to your log', 'Export at any time'] },
  { id: 'plus' as const, name: 'Plus', line: 'For keeping a few resumes and roles going.', above: 'Free', points: points(plus) },
  { id: 'pro' as const, name: 'Pro', line: 'For when you are looking, or always ready to.', above: 'Plus', points: points(pro) },
];

const when = OPEN ? '' : 'The paid plans are not open yet. ';
export const QUESTIONS: { q: string; a: string }[] = [
  { q: 'Can I buy Plus or Pro today?', a: OPEN ? 'Yes. Open Plan and billing in the app.' : 'No. Flexmywork starts with the free plan, and Plus and Pro open after that. The prices here are the ones we plan to start with. Nobody can pay us anything yet.' },
  { q: 'What happens if I go over a limit?', a: 'You cannot add one more, and that is all. Nothing you already have is hidden or deleted. You can still open it, change it, export it and remove it.' + (OPENED.ask ? ' Chats with your log are the exception: a new chat over the limit deletes the oldest one, a full chat asks you to start a new one, and a chat you do not use is deleted after the days shown above. The entries a chat found always stay in your log.' : '') + (OPENED.interview ? ' Practice interviews are deleted after the same number of days, and the last ten are kept.' : '') },
  { q: 'Can I move between plans?', a: `${when}You will move up or down from the app. Moving up starts at once: you pay the new price less what is left of the old one. Moving down starts when the time you paid for ends, and until then you keep what you have. Whatever you made stays, also when it is more than the smaller plan holds.${OPENED.ask ? ' Only chats with your log are different: the oldest ones over the smaller limit are deleted after 30 days, and the app shows the day.' : ''}` },
  { q: 'What are credits?', a: `They pay for help with writing. Making a log entry or a resume line clearer mostly takes one to three. Fitting a whole resume to a job, or a career plan to you, takes up to 17. They start again every month and do not add up. Writing it yourself is never limited.${data.creditsOpen ? '' : ' This help is not switched on yet, and until then no credit is used.'}` },
  { q: 'Can I cancel?', a: `${when}You will cancel from the app, without writing to anyone. You keep your plan until the end of the time you paid for, and then you are on the free plan with everything you made still there.${OPENED.ask ? ' Only the oldest chats with your log, over what Free keeps, go 30 days later.' : ''}` },
  { q: 'Can I get my money back?', a: 'Yes, within 7 days of a payment. Write to us and we give it back in full. After that a payment is not returned, but you can cancel at any time so that there is no next one.' },
  { q: 'Is a project boost part of a plan?', a: 'No. A boost is a separate one-time payment for a higher place on the leaderboard. It buys that place, not visitors, users, jobs or a larger plan, and it is not paid back once it was shown. The terms have the full rules.' },
  { q: 'Is tax included?', a: 'No. Where a sales tax such as GST or VAT applies, it is added at checkout, and you see the full amount before you pay.' },
  { q: 'Who takes the payment?', a: 'Dodo Payments. It is the seller of record: it sells you the plan for us, takes the payment, handles the tax and sends the receipt, so its name is on your statement. We never see or keep your card number.' },
  { q: 'What do you do with my data if I stop paying?', a: `Your log, files and resumes stay in your account, and you can export or delete them on the free plan too.${OPENED.ask ? ' Old chats with your log, over what Free keeps, are deleted after 30 days.' : ''} We do not sell your data on any plan.` },
  { q: 'Is there a price for India or for students?', a: `In India Plus costs ${PRICE.plus.monthlyInr} a month or ${PRICE.plus.yearlyInr} a year, and Pro ${PRICE.pro.monthlyInr} a month or ${PRICE.pro.yearlyInr} a year. There is no student price yet. The free plan has the whole work log, and that is the part that matters most while you study.` },
  { q: 'Can I run it myself instead?', a: 'Yes. The code is open source under the MIT licence. If you host it yourself, there is nothing to pay us.' },
];
