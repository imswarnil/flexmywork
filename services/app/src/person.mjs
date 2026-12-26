// What the app says about a person on their row in the master table (flexmywork-newsletter; the shapes are
// in services/DATA.md, section 1): that they have an account, which days they opened the app, how many
// entries they have, and the name, headline and place from their profile. Numbers and dates, never a word
// of what they wrote.
//
// The row is reached with the person's own narrowed sign-in, which may change only the fields listed in
// scope.mjs, only on the row of the email in their verified token, and may read nothing there. So what
// must be remembered to write it (the days) is kept in the person's own space, row SEEN.
// Nothing here may ever fail or hold up a request: every step ends in a log line with an error name.
import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { PEOPLE_TABLE, personEmail } from "./scope.mjs";
import { LIMITS } from "./limits.mjs";
import { Refused } from "./check.mjs";
import { get, patch, bump, today } from "./store.mjs";
import { addVisitor, dropVisitor, forgetVisitor, nameVisitor, takeBatch, validVid } from "../../api/src/signals.mjs";

const failed = (err) => err?.name === "ConditionalCheckFailedException";
/** One change to the person's row. `set` with undefined or "" takes the field off; `once` keeps what is there. False when `only` said no. */
async function write({ db, person }, { set = {}, once = {}, add = {}, only }) {
  const names = {}, values = {}, sets = [], gone = [];
  const n = (k) => { names[`#${k}`] = k; return `#${k}`; };
  for (const [k, v] of Object.entries(set)) { if (v === undefined || v === "") gone.push(n(k)); else { sets.push(`${n(k)} = :${k}`); values[`:${k}`] = v; } }
  for (const [k, v] of Object.entries(once)) { sets.push(`${n(k)} = if_not_exists(#${k}, :${k})`); values[`:${k}`] = v; }
  const adds = Object.entries(add).map(([k, v]) => { values[`:${k}`] = v; return `${n(k)} :${k}`; });
  if (only) { Object.assign(names, only.names); Object.assign(values, only.values); }
  try {
    await db.send(new UpdateCommand({ TableName: PEOPLE_TABLE, Key: { email: person },
      UpdateExpression: [sets.length && `SET ${sets.join(", ")}`, gone.length && `REMOVE ${gone.join(", ")}`, adds.length && `ADD ${adds.join(", ")}`].filter(Boolean).join(" "),
      ConditionExpression: only?.text, ExpressionAttributeNames: Object.keys(names).length ? names : undefined, ExpressionAttributeValues: Object.keys(values).length ? values : undefined }));
    return true;
  } catch (err) { if (failed(err)) return false; throw err; }
}
// never in the way: an error is a log line, and something slow is left behind after a moment
async function quietly(what) {
  let timer;
  try { await Promise.race([what(), new Promise((_, no) => { timer = setTimeout(() => no(Object.assign(new Error("slow"), { name: "PersonSlow" })), LIMITS.personMs); })]); }
  catch (err) { console.error("person error", err?.name || "error"); }
  finally { clearTimeout(timer); }
}

const told = new Map();   // person -> when this warm function last wrote their row
const linked = new Set(); // person and browser already tied by this warm function
/** The profile changed: say so the next time the app is opened, without waiting for the hour. */
export const profileChanged = ({ sub }) => { told.delete(sub); };

/** The app was opened (GET me). At most once an hour per person per warm function. `me` is the answer it got. */
export async function opened(ctx, me) {
  const { db, sub, person, where } = ctx, at = Date.now();
  if (!person || at - (told.get(sub) || 0) < LIMITS.personEveryMs) return;
  if (told.size >= 5000) told.clear();
  told.set(sub, at);
  await quietly(async () => {
    const now = new Date().toISOString(), day = today(), seen = (await get(db, sub, "SEEN")) || {};
    let days = seen.days || [], opens = seen.opens || 0;
    if (!days.includes(day)) {
      days = [...days, day].sort().slice(-LIMITS.seenDays); opens += 1;
      await patch(db, sub, "SEEN", { days, opens });
    }
    const place = Object.fromEntries(["country", "region", "device"].filter((k) => where?.[k]).map((k) => [k, where[k]]));
    await write(ctx, {
      set: { accountId: sub, lastSeenAt: now, updatedAt: now, seenDays: new Set(days), opens, entries: me.counts?.entries ?? 0, headline: me.headline, place: me.place, ...place },
      once: { accountAt: now, status: "none", createdAt: now, source: "app" },
    });
    // the profile's name is better than one typed into a form, and never better than what the owner typed
    if (me.name) await write(ctx, { set: { name: me.name, nameBy: "app" }, only: { text: "attribute_not_exists(#nameBy) OR #nameBy <> :owner", values: { ":owner": "owner" } } });
  });
}

/** One entry more or one less. Put right by the real count the next time the app is opened. */
export async function entriesChanged(ctx, by) {
  if (ctx.person) await quietly(() => write(ctx, { add: { entries: by }, only: { text: "attribute_exists(#accountId)", names: { "#accountId": "accountId" } } }));
}

/**
 * POST signal: what a person who allowed it did in the app, as page names and action names
 * (services/api/src/signals.mjs has the list and the checks). The browser is tied to their row the first time.
 */
export async function signal(ctx, body) {
  if (body.consent !== true || !validVid(body.vid)) throw new Refused("Invalid request.", 400);
  if (!(await bump(ctx.db, ctx.sub, "signals", LIMITS.signalsPerDay))) return { keys: [] };
  const table = ctx.signals();
  const out = await takeBatch(table, body, { site: "app", where: ctx.where, counts: false });
  if (!out) throw new Refused("Invalid request.", 400);
  const key = `${ctx.sub}|${body.vid}`;
  if (ctx.person && !linked.has(key)) await quietly(async () => {
    const seen = (await get(ctx.db, ctx.sub, "SEEN"))?.visitors || [];
    if (!(await addVisitor(ctx.db, ctx.person, body.vid))) return;
    // written down first, so that removing the account always finds what was tied to it
    if (!seen.includes(body.vid)) await patch(ctx.db, ctx.sub, "SEEN", { visitors: [...seen, body.vid].slice(-LIMITS.seenVisitors) });
    await nameVisitor(table, body.vid, ctx.person);
    if (linked.size >= 5000) linked.clear();
    linked.add(key);
  });
  return out;
}

/** POST forget-visitor: No was pressed. Needs no sign-in: the id is random and only that browser has it. */
export async function forget(table, body, own) {
  if (!validVid(body.vid)) throw new Refused("Invalid request.", 400);
  const { done } = await forgetVisitor(table, body.vid);
  for (const key of linked) if (key.endsWith(`|${body.vid}`)) linked.delete(key);
  if (own?.person) await quietly(() => dropVisitor(own.db, own.person, body.vid));
  return { done };
}

/**
 * The account is being removed: takes the app's fields off the row and deletes the journeys of the
 * browsers tied to it. True when nothing is left to do.
 */
export async function personForget(ctx, until) {
  const missing = (err) => ["ResourceNotFoundException", "AccessDeniedException"].includes(err?.name);   // not set up here: nothing was ever written
  let clear = true;
  const step = async (what) => { try { await what(); } catch (err) { console.error("remove error", err?.name || "error"); if (!missing(err)) clear = false; } };
  const visitors = (await get(ctx.db, ctx.sub, "SEEN"))?.visitors || [];
  for (const vid of visitors.filter(validVid)) {
    await step(async () => { if (!(await forgetVisitor(ctx.signals(), vid, until)).done) clear = false; });
    if (ctx.person) await step(() => dropVisitor(ctx.db, ctx.person, vid));
  }
  if (!ctx.person) return clear;
  const mine = ["accountId", "accountAt", "lastSeenAt", "seenDays", "opens", "entries", "headline", "place", "country", "region", "device"];
  await step(() => write(ctx, { set: Object.fromEntries(mine.map((k) => [k, undefined])), only: { text: "attribute_exists(email)" } }));
  await step(() => write(ctx, { set: { name: undefined, nameBy: undefined }, only: { text: "#nameBy = :app", values: { ":app": "app" } } }));
  told.set(ctx.sub, Date.now());   // the last calls before signing out do not write it again
  return clear;
}
export { personEmail };
