// Which words are states, and how each is drawn: a tone (colour) and a mark (shape), so a state never
// depends on colour alone. Used by Table.astro when the page is built and by page scripts in the browser.
export const STATE: Record<string, string> = {
  Active: 'good', Live: 'good', Paid: 'good', On: 'good', Closed: 'muted', Shipped: 'good', Sent: 'good',
  Quiet: 'warn', Draft: 'warn', Some: 'warn', 'Waiting on them': 'warn', Refunded: 'warn', Normal: 'muted', Low: 'muted', Free: 'muted', Idea: 'muted', Off: 'muted',
  Published: 'good', Approved: 'good', Done: 'good', Scheduled: 'warn', Waiting: 'warn', Missing: 'bad', Spam: 'bad',
  Healthy: 'good', Blocked: 'bad', Watching: 'warn', Slowed: 'warn',
  Gone: 'bad', Failed: 'bad', 'Waiting on us': 'bad', High: 'bad', Suspended: 'bad',
  New: 'muted', Planned: 'warn', 'In progress': 'info', Declined: 'bad', Merged: 'muted',
};
export const MARK: Record<string, string> = { good: '●', warn: '▲', bad: '◆', muted: '○', info: '◐' };
// The kinds of row on the Board. Each has its own mark; the label says the rest.
export const TYPE_MARK: Record<string, string> = { idea: '✦', feedback: '❝', suggestion: '➜', bug: '◆', issue: '▲', fix: '✔', plan: '▣' };

export const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
// The same pill Table.astro draws, as an HTML string for page scripts.
export const pill = (word: string) => { const tone = STATE[word] ?? 'muted'; return `<span class="pill ${tone}"><i aria-hidden="true">${MARK[tone]}</i>${esc(word)}</span>`; };
export const typePill = (type: string) => `<span class="pill type"><i aria-hidden="true">${TYPE_MARK[type] ?? '○'}</i>${esc(type)}</span>`;
