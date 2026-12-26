// Flexmywork app API. One Lambda behind app.flexmywork.com/api/*: everything a signed-in person keeps.
// The contract, route by route, is services/app/API.md. Keep the two in step.
//
// Every request must carry a sign-in token made for the app, in the `x-fmw-token` header (CloudFront
// replaces `Authorization` with its own signature). Who is asking is ONLY the token's `sub`: no id from
// the address, the query or the body is ever used to choose whose rows are read or written.
//
// Table flexmywork-app: pk USER#<sub>; sk PROFILE, ENTRY#<id>, COMPANY#<id>, PROJECT#<id>, SKILL#<id>,
// JOB#<id>, RESUME, COUNT#<day>, FOLDER#<id>, DOC#<id>, SITE, WATCH#<id>, PLAN, PREP#<jobId>, NOTE#<id>,
// RDOC#<id> and RBODY#<id> (a resume document and its body), FILE#<id>, GOAL#<id>.
// Bucket flexmywork-app-files-<account>: users/<sub>/<kind>/<id>.<ending>, reached only with that person's sign-in.
// An id starts with the time it was made, so the newest page is one query and an edit never moves the
// row. The table is reached only through scope.mjs, as that one person. One kind of row sits outside
// every person: HANDLE#<handle> / SITE, the copy of a published page (site.mjs says how it is kept safe).
// Table flexmywork-support: pk USER#<sub>; sk THREAD, MSG#<time>#<id>. Shared with the admin API.
//
//   handler.mjs  who is asking, which route, the answer        store.mjs   the few ways the table is read and written
//   check.mjs    what a request may hold                       limits.mjs  every limit
//   log.mjs      entries, GIF search, search and reindex       embed.mjs   embeddings (Bedrock) and scoring
//   people.mjs   profile, resume, export, removing the account  resume.mjs  a resume's text as a structure
//   work.mjs     companies, projects, skills, jobs, links      fetch.mjs, html.mjs, page.mjs   reading a page by its link
//   usage.mjs    feature counts                                mcp.mjs, bearer.mjs   the Claude connector
//   docs.mjs     folders and documents                         site.mjs    the public page and its handle
//   watch.mjs    dream roles and careers pages                 careers.mjs the openings on a careers page
//   plan.mjs     the roadmap, from the person's own rows       prepare.mjs getting ready for an interview
//   notes.mjs    notifications                                 support.mjs the chat with the team
//   wires.mjs    rows as the app gets them                     icons.mjs   technology names and their icons
//   rdocs.mjs    resume documents from the editor              goals.mjs   goals and their steps
//   files.mjs    the person's files                            bucket.mjs, sign.mjs   signed addresses into their folder
//   ask.mjs      ask your log: quotes, counted
//
// Status codes: never 403 or 404, which CloudFront turns into a page. 401 sign in, 400 bad request, 422 refused,
// 429 too many today. Logs hold route names and error names only: never text, names, addresses or ids.
import { timingSafeEqual } from "node:crypto";
import { checkToken, APP_CLIENT } from "../../api/src/token.mjs";
import { searchGiphy } from "../../api/src/giphy.mjs";
import { LIMITS } from "./limits.mjs";
import { Refused } from "./check.mjs";
import * as scope from "./scope.mjs";
import { makeEmbed } from "./embed.mjs";
import { makeFetchPage } from "./fetch.mjs";
import * as log from "./log.mjs";
import * as people from "./people.mjs";
import * as work from "./work.mjs";
import { active, called } from "./usage.mjs";
import { mcp, metadata } from "./mcp.mjs";
import * as docs from "./docs.mjs";
import * as site from "./site.mjs";
import * as watch from "./watch.mjs";
import * as plan from "./plan.mjs";
import * as prepare from "./prepare.mjs";
import * as notes from "./notes.mjs";
import * as support from "./support.mjs";
import * as files from "./files.mjs";
import * as rdocs from "./rdocs.mjs";
import * as goals from "./goals.mjs";
import { ask } from "./ask.mjs";
import { filesFor as realFilesFor } from "./bucket.mjs";

const json = (statusCode, obj) => ({
  statusCode,
  headers: { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" },
  body: JSON.stringify(obj),
});

// (ctx, query) for GET and (ctx, body) for POST. Each answers what goes after `ok: true`, or throws Refused.
const READ = {
  me: people.meRead, entries: (ctx, q) => log.entriesRead(ctx, { before: q.before }), export: (ctx, q) => people.exportAll(ctx, { before: q.before }), resume: people.resumeRead,
  companies: work.companiesRead, projects: work.projectsRead, skills: work.skillsRead, jobs: work.jobsRead, job: work.jobRead,
  docs: docs.docsRead, site: site.siteRead, watches: watch.watchesRead, plan: plan.planRead, prepare: (ctx, q) => prepare.prepareRead(ctx, { jobId: q.jobId }),
  notifications: notes.notificationsRead, support: support.supportRead,
  resumes: rdocs.resumesRead, "resume-doc": rdocs.resumeDocRead, files: (ctx, q) => files.filesRead(ctx, { kind: q.kind }), file: files.fileRead,
  project: work.projectRead, goals: goals.goalsRead,
};
const WRITE = {
  me: people.meWrite, "account-remove": people.accountRemove, resume: people.resumeWrite, "resume-apply": people.resumeApply,
  entry: (ctx, body) => log.entryWrite(ctx, body), "entry-remove": log.entryRemove, gifs: log.gifs, search: (ctx, body) => log.search(ctx, body), reindex: log.reindex,
  company: work.companyWrite, "company-remove": work.companyRemove, project: work.projectWrite, "project-remove": work.projectRemove,
  skill: work.skillWrite, "skill-remove": work.skillRemove, job: work.jobWrite, "job-remove": work.jobRemove, link: work.link,
  doc: docs.docWrite, "doc-remove": docs.docRemove, folder: docs.folderWrite, "folder-remove": docs.folderRemove,
  site: site.siteWrite, "site-publish": site.sitePublish, watch: watch.watchWrite, "watch-remove": watch.watchRemove, "watch-check": watch.watchCheck,
  "plan-step": plan.planStep, "prepare-note": prepare.prepareNote, "notifications-read": notes.notificationsMark,
  support: support.supportWrite, "support-read": support.supportMark,
  "resume-doc": rdocs.resumeDocWrite, "resume-doc-remove": rdocs.resumeDocRemove,
  "file-start": files.fileStart, "file-done": files.fileDone, "file-remove": files.fileRemove,
  ask: (ctx, body) => ask(ctx, body),   // as the app: the connector has no way to this route
  goal: goals.goalWrite, "goal-step": goals.goalStep, "goal-remove": goals.goalRemove,
};

const same = (a, b) => { const x = Buffer.from(typeof a === "string" ? a : ""), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

/** Everything but `jwks` has a real default; tests pass their own. */
export const makeHandler = ({ jwks, tableFor = scope.tableFor, publicTable = scope.publicTable, embed = makeEmbed(), gifSearch = searchGiphy, fetchPage = makeFetchPage(), filesFor = realFilesFor } = {}) => async (event) => {
  const method = event?.requestContext?.http?.method || "GET";
  const path = (event?.rawPath || "/").replace(/\/+$/, "");
  const route = path.slice(path.lastIndexOf("/") + 1);
  const deps = { embed, gifSearch, fetchPage };

  // The connector's own way in (infra/create-connector.sh): CloudFront adds a header only it knows.
  const edge = process.env.EDGE_SECRET;
  if (edge && !same(event?.headers?.["x-fmw-edge"], edge)) return json(401, { ok: false, error: "Sign in again." });
  if (method === "GET" && path.includes("/.well-known/oauth-protected-resource")) return metadata();
  if (route === "mcp") return mcp(event, { jwks, tableFor, deps });
  if (process.env.CONNECTOR_ONLY) return json(400, { ok: false, error: "Unknown route." });   // that way in serves the connector and nothing else

  if (method !== "GET" && method !== "POST") return json(405, { ok: false, error: "Method not allowed" });

  // A published page, for anyone: no token is read, no person is taken on, and the function's own
  // sign-in can read nothing but the one row a handle names (site.mjs).
  if (method === "GET" && route === "public") {
    try {
      const out = await site.publicRead(publicTable(), event?.queryStringParameters || {});
      called("GET public");
      return { ...json(200, { ok: true, ...out }), headers: { "content-type": "application/json", "cache-control": `public, max-age=${LIMITS.publicCacheSeconds}`, "x-content-type-options": "nosniff" } };
    } catch (err) {
      if (err instanceof Refused) return json(err.status, { ok: false, error: err.message });
      console.error("app error", route, err?.name || "error");
      return json(500, { ok: false, error: "That did not work. Try again." });
    }
  }

  const who = await checkToken(event?.headers?.["x-fmw-token"], { clients: [APP_CLIENT], jwks });
  if (!who || !scope.SUB.test(who.sub)) return json(401, { ok: false, error: "Sign in again." });
  const sub = who.sub;

  try {
    const run = Object.hasOwn(method === "GET" ? READ : WRITE, route) ? (method === "GET" ? READ : WRITE)[route] : null;
    if (!run) return json(400, { ok: false, error: "Unknown route." });
    let input = event?.queryStringParameters || {};
    if (method === "POST") {
      try {
        const text = event.isBase64Encoded ? Buffer.from(event.body || "", "base64").toString("utf8") : (event.body || "{}");
        if (text.length > (LIMITS.bodyBytesFor[route] || LIMITS.bodyBytes)) throw new Error("too large");
        input = JSON.parse(text);
        if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("not an object");
      } catch { return json(400, { ok: false, error: "Invalid request." }); }
    }
    const db = await tableFor(sub);
    await active(db, sub);
    let folder;
    // `files()` is the files bucket as this one person (null while files are off), asked for once and only when a route needs it
    const ctx = { db, sub, deps, email: who.email, files: () => (folder ||= filesFor(sub)) };   // the address is used by the support chat only, and never logged
    const out = await run(ctx, input);
    if (method === "POST") await site.refresh(ctx, route, input);   // a published page follows what it was made from
    called(`${method} ${route}`);
    return json(200, { ok: true, ...out });
  } catch (err) {
    if (err instanceof Refused) return json(err.status, { ok: false, error: err.message, ...err.more });
    console.error("app error", route, err?.name || "error");
    return json(500, { ok: false, error: "That did not work. Try again." });
  }
};
export const handler = makeHandler();
