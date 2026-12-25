// Rows as the app gets them: no keys, nothing about whose they are. Kept apart so that every module can
// use them without importing one another.
import { iconFor } from "./icons.mjs";

export const profileWire = (p = {}) => ({ name: p.name || "", headline: p.headline || "", place: p.place || "", about: p.about || "", targetRole: p.targetRole || "", links: p.links || [], education: p.education || [] });
export const companyWire = (r) => ({ id: r.id, name: r.name, industry: r.industry || "", role: r.role || "", start: r.start || "", end: r.end || "", place: r.place || "",
  confidential: r.confidential === true, alias: r.alias || "", createdAt: r.createdAt, updatedAt: r.updatedAt });
export const projectWire = (r) => ({ id: r.id, name: r.name, companyId: r.companyId, about: r.about || "", links: r.links || [], tech: r.tech || [], createdAt: r.createdAt, updatedAt: r.updatedAt });
/** `icon` is the person's own choice, else the built-in one for that name, else none. */
export const skillWire = (r) => ({ id: r.id, name: r.name, level: r.level, wantToLearn: r.wantToLearn === true, icon: r.icon || iconFor(r.name), createdAt: r.createdAt, updatedAt: r.updatedAt });
export const jobWire = (r, withText = false) => ({ id: r.id, title: r.title, company: r.company || "", place: r.place || "", url: r.url || "", requirements: r.requirements || [],
  status: r.status || "saved", notes: r.notes || "", text: withText ? r.text || "" : undefined, hasText: !!r.text, createdAt: r.createdAt, updatedAt: r.updatedAt });
