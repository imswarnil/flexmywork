// Notifications: short rows the API itself writes into the person's own space when something happened
// for them (a careers page showed a new match, the team answered, a resume was read). Nothing is sent
// anywhere: the app reads them. A row deletes itself after LIMITS.noteDays, and only the newest are kept.
import { createHash } from "node:crypto";
import { LIMITS } from "./limits.mjs";
import { Refused } from "./check.mjs";
import { ID, newId, put, patch, del, all } from "./store.mjs";
import { threadRow } from "./support.mjs";
import { fromTalks } from "./sitechat.mjs";

const wire = (r) => ({ id: r.id, kind: r.kind, title: r.title, body: r.body || "", screen: r.screen, ref: r.ref || "", read: r.read === true, createdAt: r.createdAt });
const live = (r) => !(r.expiresAt < Date.now() / 1000);   // the table deletes old rows when it gets to them, which may be days late

/**
 * Writes one notification. Never throws and never stands in the way of what caused it. With `id`, the
 * same thing is told once however often this is called.
 */
export async function note({ db, sub }, { id, kind, title, body = "", screen, ref = "" }) {
  try {
    const now = new Date().toISOString();
    const row = { id: id || newId(now), kind, title, body, screen, ref: ref || undefined, read: false, createdAt: now, expiresAt: Math.floor(Date.now() / 1000) + LIMITS.noteDays * 86400 };
    await put(db, sub, `NOTE#${row.id}`, row, { fresh: true });
    const kept = await all(db, sub, "NOTE#", LIMITS.notes + 25);
    for (const old of kept.slice(LIMITS.notes)) await del(db, sub, old.sk);   // the oldest go when there are too many
  } catch (err) {
    if (err?.name !== "ConditionalCheckFailedException") console.error("note error", err?.name || "error");
  }
}

const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
/** The team answered in the support chat (the admin API cannot write here): told once per answer. */
async function fromSupport(ctx) {
  try {
    const t = await threadRow(ctx);
    if (t?.unreadForPerson !== true || typeof t.lastTeamAt !== "string" || !TIME.test(t.lastTeamAt)) return;
    const id = `${t.lastTeamAt.replace(/[-:.]/g, "")}-${createHash("sha256").update(`support ${t.lastTeamAt}`).digest("hex").slice(0, 12)}`;
    await note(ctx, { id, kind: "support", title: "The team answered your message", screen: "support" });
  } catch (err) {
    console.error("note error", err?.name || "error");   // the support table may not be there yet
  }
}

export async function notificationsRead(ctx) {
  await Promise.all([fromSupport(ctx), fromTalks(ctx)]);
  const rows = (await all(ctx.db, ctx.sub, "NOTE#", LIMITS.notes + 25)).filter(live);
  return { notifications: rows.slice(0, LIMITS.notesPage).map(wire), unread: rows.filter((r) => r.read !== true).length };
}

export async function notificationsMark(ctx, body) {
  const { db, sub } = ctx;
  let ids;
  if (body.all === true) ids = (await all(db, sub, "NOTE#", LIMITS.notes + 25)).filter((r) => r.read !== true).map((r) => r.id);
  else {
    if (!Array.isArray(body.ids) || !body.ids.length || body.ids.length > LIMITS.notesPage || !body.ids.every((x) => typeof x === "string" && ID.test(x))) throw new Refused("Invalid request.", 400);
    ids = [...new Set(body.ids)];
  }
  for (let i = 0; i < ids.length; i += 25) await Promise.all(ids.slice(i, i + 25).map((id) => patch(db, sub, `NOTE#${id}`, { read: true }, { mustExist: true, touch: false })));
  return { unread: (await all(db, sub, "NOTE#", LIMITS.notes + 25)).filter((r) => live(r) && r.read !== true).length };
}
