// Rows as the app gets them: no keys, nothing about whose they are. Kept apart so that every module can
// use them without importing one another.
import { iconFor } from "./icons.mjs";
import { skillId } from "./store.mjs";
import { cleanIcon } from "./favicon.mjs";

export const profileWire = (p = {}) => ({ name: p.name || "", headline: p.headline || "", place: p.place || "", about: p.about || "", targetRole: p.targetRole || "", links: p.links || [], industries: p.industries || [], education: p.education || [], languages: p.languages || [], certificates: p.certificates || [], avatar: p.avatar || "" });
export const companyWire = (r) => ({ id: r.id, name: r.name, industry: r.industry || "", role: r.role || "", start: r.start || "", end: r.end || "", place: r.place || "",
  confidential: r.confidential === true, alias: r.alias || "", website: r.website || "", icon: cleanIcon(r.icon), createdAt: r.createdAt, updatedAt: r.updatedAt });
/**
 * A project saved before it had more than a name, a company, an about, links and tech reads the same, with
 * the new fields empty. `links` stays the plain addresses; `linkList` is the same links with their labels.
 */
export const projectWire = (r) => ({ id: r.id, name: r.name, companyId: r.companyId, side: !r.companyId, about: r.about || "", role: r.role || "", status: r.status || "",
  start: r.start || "", end: r.end || "", summary: r.summary || "", highlights: r.highlights || [], outcome: r.outcome || "",
  results: (r.results || []).map((x) => ({ label: x.label, value: x.value || "", before: x.before || "", after: x.after || "", how: x.how || "", entryId: x.entryId || "" })), teamSize: r.teamSize ?? null,
  links: r.links || [], linkList: r.linkList || (r.links || []).map((url) => ({ label: "", url })), tech: r.tech || [],
  skills: (r.tech || []).map((name) => ({ id: skillId(name), name, icon: iconFor(name) })),
  kind: r.kind || "", problem: r.problem || "", features: r.features || [], featureList: (r.featureList || (r.features || []).map((text) => ({ text }))).map((f) => ({ text: f.text, fileId: f.fileId || "", taskId: f.taskId || "" })), industry: r.industry || "", learned: r.learned || "", icon: r.icon || "", iconImage: r.iconImage || "",
  images: r.images || [], cover: r.cover || "", createdAt: r.createdAt, updatedAt: r.updatedAt });
/** `icon` is the person's own choice, else the built-in one for that name, else none. */
export const skillWire = (r) => ({ id: r.id, name: r.name, level: r.wantToLearn === true ? undefined : r.level, wantToLearn: r.wantToLearn === true, handsOn: r.handsOn === true, lastUsed: r.lastUsed || "", group: r.group || "", note: r.note || "", icon: r.icon || iconFor(r.name), createdAt: r.createdAt, updatedAt: r.updatedAt });
export const jobWire = (r, withText = false) => ({ id: r.id, title: r.title, company: r.company || "", place: r.place || "", url: r.url || "", requirements: r.requirements || [],
  status: r.status || "saved", notes: r.notes || "", resumeId: r.resumeId || "", appliedAt: r.appliedAt || "", text: withText ? r.text || "" : undefined, hasText: !!r.text, createdAt: r.createdAt, updatedAt: r.updatedAt });
