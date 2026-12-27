// A person's own listings: the cards they put forward for flexmywork.com/projects.
//
// A project is private until its owner lists it, and only what is on the card is public: a name, one line, a
// link, a drawing from our set, up to five technologies and, if they want, the address of their own page. The
// card is a copy: changing the project later changes nothing on the board.
//
// Two rows. LISTING#<project> is the person's own, with their narrowed sign-in: it goes in their export and
// goes with their account. CHECK / <card> in flexmywork-projects is what we look at (projectboard.mjs). Every
// new card and every change waits for us; while a change waits, the card we approved stays up.
import { DeleteCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { randomBytes } from "node:crypto";
import { LIMITS } from "./limits.mjs";
import { Refused, listingFields } from "./check.mjs";
import { ID, all, bump, del, get, put } from "./store.mjs";
import { PROJECTS_TABLE as TABLE } from "./scope.mjs";
import { BOOST } from "./boost-rules.mjs";
import { checkUrl } from "./fetch.mjs";
import { boardOn, placeOf, row, shelf } from "./projectboard.mjs";

const OFF = "The project board is not open yet.";
const GONE = "That project is no longer here.";
const no = (err) => err?.name === "ConditionalCheckFailedException";

/** A listing as the app gets it. `state`: waiting, live, refused, hidden, off or unsent. `shown`: a card of it is on the board now. */
const wire = (r, check) => ({
  id: r.id, project: r.project, name: r.name, line: r.line, link: r.link, icon: r.icon, tech: r.tech || [], showPage: r.showPage === true, handle: r.handle || "",
  state: r.off ? "off" : check?.state || "unsent", shown: !r.off && check?.shown === true, reason: r.off ? "" : check?.reason || "", sentAt: check?.sentAt || r.sentAt || "", decidedAt: check?.decidedAt || "",
});
const checkOf = async (own, r) => (r.off ? null : row(own, "CHECK", r.id));

/** Why a project may not be listed, or "". */
async function closed({ db, sub }, project) {
  if (!project) return GONE;
  const company = project.companyId ? await get(db, sub, `COMPANY#${project.companyId}`) : null;
  return company?.confidential ? "This project belongs to a company you marked confidential, so it cannot be listed." : "";
}

/** A web address anyone can open: https, a name and not numbers, no port, no sign-in in it. The page itself is never read. */
function publicLink(raw) {
  if (typeof raw !== "string" || !/^https:\/\//i.test(raw.trim())) throw new Refused("The link starts with https://.");
  try { return checkUrl(raw).href; } catch { throw new Refused("That link does not work here. Use a public https address, like https://example.com."); }
}

/** `GET listings`: all of them, each with where it stands. */
export async function listingsRead(ctx) {
  const rows = await all(ctx.db, ctx.sub, "LISTING#"), on = boardOn();
  if (!on) return { on, rules: BOOST, listings: rows.map((r) => ({ ...wire(r, null), standing: null })) };
  const own = ctx.own();
  return { on, rules: BOOST, listings: await Promise.all(rows.map(async (r) => { const l = wire(r, await checkOf(own, r)); return { ...l, standing: l.shown ? await placeOf(own, l.id) : null }; })) };
}

/** `GET listing-stats?project=`: what the counters hold of one card, by the day. Numbers only. */
export async function statsRead(ctx, { project } = {}) {
  const r = typeof project === "string" && ID.test(project) ? await get(ctx.db, ctx.sub, `LISTING#${project}`) : null;
  if (!r) throw new Refused("This project is not listed.", 400);
  const rows = boardOn() ? await shelf(ctx.own(), `COUNT#${r.id}`) : [];
  const days = rows.map((c) => ({ day: c.sk, board: c.board || 0, app: c.app || 0, click: c.click || 0, maker: c.maker || 0 })).sort((a, b) => (a.day < b.day ? -1 : 1));
  return { days, total: days.reduce((t, d) => ({ board: t.board + d.board, app: t.app + d.app, click: t.click + d.click, maker: t.maker + d.maker }), { board: 0, app: 0, click: 0, maker: 0 }) };
}

/** `POST listing`: a new card, or a change to one. It goes to us to be looked at, never straight to the board. */
export async function listingWrite(ctx, body) {
  const { db, sub } = ctx;
  if (!boardOn()) throw new Refused(OFF);
  if (typeof body.project !== "string" || !ID.test(body.project)) throw new Refused(GONE, 400);
  const f = { ...listingFields(body), link: publicLink(body.link) }, project = await get(db, sub, `PROJECT#${body.project}`), why = await closed(ctx, project);
  if (why) throw new Refused(why, project ? 422 : 400);
  const [old, site] = await Promise.all([get(db, sub, `LISTING#${body.project}`), f.showPage ? get(db, sub, "SITE") : null]);
  const handle = f.showPage && site?.published === true && site.handle ? site.handle : "";
  if (f.showPage && !handle) throw new Refused("Publish your website first, or list the project without a link to it.");
  if (!old && (await all(db, sub, "LISTING#")).length >= LIMITS.listings) throw new Refused(`You can list up to ${LIMITS.listings} projects.`);
  if (!(await bump(db, sub, "listings", LIMITS.listingsPerDay))) throw new Refused("That is a lot of changes for one day. Try again tomorrow.", 429);
  const sentAt = new Date().toISOString(), card = { name: f.name, line: f.line, link: f.link, icon: f.icon, tech: f.tech, handle };
  // the same address every time the project is listed, so its numbers stay together
  const mine = { id: old?.id || randomBytes(8).toString("hex"), project: body.project, ...card, showPage: f.showPage, sentAt, createdAt: old?.createdAt || sentAt };
  await put(db, sub, `LISTING#${body.project}`, mine);
  const { Attributes } = await ctx.own().send(new UpdateCommand({ TableName: TABLE, Key: { pk: "CHECK", sk: mine.id }, ReturnValues: "ALL_NEW",
    UpdateExpression: "SET #id = :id, #owner = :me, #state = :w, #next = :card, #sentAt = :at REMOVE #reason", ConditionExpression: "attribute_not_exists(pk) OR #owner = :me",
    ExpressionAttributeNames: { "#id": "id", "#owner": "owner", "#state": "state", "#next": "next", "#sentAt": "sentAt", "#reason": "reason" },
    ExpressionAttributeValues: { ":id": mine.id, ":me": sub, ":w": "waiting", ":card": card, ":at": sentAt } }));
  return { listing: wire(mine, Attributes) };
}

const drop = (own, pk, id, sub) => own.send(new DeleteCommand({ TableName: TABLE, Key: { pk, sk: id }, ConditionExpression: "attribute_not_exists(pk) OR #owner = :me", ExpressionAttributeNames: { "#owner": "owner" }, ExpressionAttributeValues: { ":me": sub } }))
  .catch((err) => { if (!no(err)) throw err; });
/** Off the board at once. What we look at goes first: an approval on its way then finds nothing, and takes back what it put up. */
async function takeDown(ctx, r) { const own = ctx.own(); await drop(own, "CHECK", r.id, ctx.sub); await drop(own, "LIVE", r.id, ctx.sub); }

/** `POST listing-off` { project }: the card comes down now. The numbers stay, and the project can be listed again. */
export async function listingOff(ctx, body) {
  const r = typeof body.project === "string" && ID.test(body.project) ? await get(ctx.db, ctx.sub, `LISTING#${body.project}`) : null;
  if (!r) throw new Refused("This project is not listed.", 400);
  await takeDown(ctx, r);
  const off = { ...r, off: true }; delete off.pk; delete off.sk;
  await put(ctx.db, ctx.sub, r.sk, off);
  return { listing: wire(off, null) };
}

const FEEDS = new Set(["project", "project-remove", "company", "import-undo"]);
/** After a change to projects or companies: a project that is gone, or now belongs to a confidential company, comes off the board. */
export async function follow(ctx, route) {
  if (!FEEDS.has(route) || !boardOn()) return;
  const { db, sub } = ctx, rows = (await all(db, sub, "LISTING#")).filter((r) => !r.off || route === "project-remove");
  for (const r of rows) {
    const project = await get(db, sub, `PROJECT#${r.project}`);
    if (project && !(await closed(ctx, project))) continue;
    if (project) await listingOff(ctx, { project: r.project });
    else { await forget(ctx, r); await del(db, sub, r.sk); }
  }
}

async function forget(ctx, r) {
  await takeDown(ctx, r);
  const own = ctx.own();
  for (const c of await shelf(own, `COUNT#${r.id}`)) await own.send(new DeleteCommand({ TableName: TABLE, Key: { pk: c.pk, sk: c.sk } }));
}
/** For removing the account: every card and its numbers go. What was paid stays with the payments (docs/payments.md). False when time ran out. */
export async function listingsForget(ctx, until) {
  for (const r of await all(ctx.db, ctx.sub, "LISTING#")) {
    if (Date.now() > until) return false;
    await forget(ctx, r);
    await del(ctx.db, ctx.sub, r.sk);
  }
  return true;
}
/** For the copy of everything. */
export async function listingsAll(ctx) {
  const rows = await all(ctx.db, ctx.sub, "LISTING#"), on = boardOn();
  return Promise.all(rows.map(async (r) => wire(r, on ? await checkOf(ctx.own(), r).catch(() => null) : null)));
}
