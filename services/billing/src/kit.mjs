// What the parts of the billing function share.
export class Refused extends Error { constructor(message, status = 422, more) { super(message); this.status = status; this.more = more; } }
/** A person is only ever sent to a page there. */
export const DODO_PAGES = /^https:\/\/([a-z0-9-]+\.)*dodopayments\.com\//;
/** The confirmed address of a sign-in, or "". */
export const emailOf = (who) => { const e = String(who.email || "").trim().toLowerCase(); return (who.email_verified === true || who.email_verified === "true") && /^[^\s@#]{1,100}@[^\s@]+\.[^\s@]+$/.test(e) ? e : ""; };
