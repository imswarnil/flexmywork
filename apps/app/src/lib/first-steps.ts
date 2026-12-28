// What this browser remembers of the first steps: that a reminder was made, and that the list was put away. Nothing is sent.
const KEYS = { reminded: 'fmw-reminded', away: 'fmw-steps-away' };
const has = (k: string) => { try { return localStorage.getItem(k) === '1'; } catch { return false; } };
const keep = (k: string) => { try { localStorage.setItem(k, '1'); } catch { /* asked again next time */ } };
export const hasReminder = () => has(KEYS.reminded), reminded = () => keep(KEYS.reminded);
export const isAway = () => has(KEYS.away), putAway = () => keep(KEYS.away);
