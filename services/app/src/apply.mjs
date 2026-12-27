// "Your application details": what a person types again on every application form. One row, APPLY, read and written only by
// that person. It never goes to a public page, a resume, or a tool of the connector (APPLY is not in PART of mcp/gate.mjs), and it is in
// the export and goes with the account. Nothing here sends an application: the person does (docs/applying.md).
import { applyFields } from "./check.mjs";
import { get, patch } from "./store.mjs";

export const APPLY_TEXTS = ["firstName", "lastName", "email", "phone", "city", "country", "linkedin", "github", "website", "notice", "payNow", "payWanted", "permission", "relocate"];
export const applyWire = (r) => (r ? { ...Object.fromEntries(APPLY_TEXTS.map((k) => [k, r[k] || ""])), answers: r.answers || [], updatedAt: r.updatedAt } : null);

/** `GET apply`: null until something was saved. The app then offers what the profile already says. */
export const applyRead = async ({ db, sub }) => ({ apply: applyWire(await get(db, sub, "APPLY")) });
/** `POST apply`: the fields that were sent. "" takes one off; `answers` replaces the list. */
export const applyWrite = async ({ db, sub }, body) => ({ apply: applyWire(await patch(db, sub, "APPLY", applyFields(body))) });
