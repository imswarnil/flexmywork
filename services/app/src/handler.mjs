// Flexmywork app API. One Lambda behind app.flexmywork.com/api/*: everything a signed-in person keeps.
// The contract, route by route, is services/app/API.md. Keep the two in step.
//
// Every request must carry a sign-in token made for the app, in the `x-fmw-token` header (CloudFront
// replaces `Authorization` with its own signature). Who is asking is ONLY the token's `sub`: no id from
// the address, the query or the body is ever used to choose whose rows are read or written.
//
// Table flexmywork-app: pk USER#<sub>; sk PROFILE, ENTRY#<id>, COMPANY#<id>, PROJECT#<id>, SKILL#<id>,
// JOB#<id>, RESUME, COUNT#<day>, FOLDER#<id>, DOC#<id>, SITE, WATCH#<id>, ALERT#<id>, PLAN, PREP#<jobId>, NOTE#<id>,
// RDOC#<id> and RBODY#<id> (a resume document and its body), FILE#<id>, CHAT#<id> and CHATMSG#<chat>#<id> (chats with the log), INTERVIEW#<id> and INTERVIEWSAID#<id>#<q> (practice interviews), GOAL#<id>, LISTING#<project>, LEARN#<id>, STRENGTH#<id>, SKILLIGNORE, APPLY, TASK#<project>#<id> (a card of a project's plan), IDEAS, IMPORT#<id> (what one resume import made), CLAUDE (what the Claude connector may do), GRANT#<id>, CODE#<id>, KEY#<id> and DEVAPP#<id> (other tools: grants.mjs), SEEN (the days the app
// was opened and the browsers tied to the account).
// Bucket flexmywork-app-files-<account>: users/<sub>/<kind>/<id>.<ending>, reached only with that person's sign-in.
// An id starts with the time it was made, so the newest page is one query and an edit never moves the
// row. The table is reached only through scope.mjs, as that one person. One kind of row sits outside
// every person: HANDLE#<handle> / SITE, the copy of a published page (site.mjs says how it is kept safe).
// Table flexmywork-sitechat: talks with people who wrote on a public page (sitechat.mjs says who may touch what).
// Table flexmywork-support: pk USER#<sub>; sk THREAD, MSG#<time>#<id>. Shared with the admin API.
//
//   handler.mjs  who is asking, which route, the answer        store.mjs   the few ways the table is read and written
//   check.mjs    what a request may hold                       limits.mjs  every limit
//   log.mjs      entries, GIF search, search and reindex       embed.mjs   embeddings (Bedrock) and scoring
//   memory.mjs   the search over everything that connected tools use, with rows MEMO#<hash> of its own
//   people.mjs   profile, resume, export, removing the account  resume.mjs  a resume's text as a structure
//   work.mjs     companies, projects, skills, jobs, links      fetch.mjs, html.mjs, page.mjs   reading a page by its link
//   favicon.mjs  a company's own icon, from its website
//   usage.mjs    feature counts                                mcp.mjs, mcp/, redact.mjs   the Claude connector
//   oauth.mjs, oauth-api.mjs, clients.mjs, grants.mjs, credential.mjs, bearer.mjs   the sign-in we run for other tools
//   authorize.mjs what a person lets in, API keys, own apps      rest.mjs   /api/v1, the same tools for scripts
//   docs.mjs     folders and documents                         site.mjs    the public page and its handle
//   watch.mjs    dream roles and careers pages                 careers.mjs the openings on a careers page
//   find.mjs     openings by role, from two public lists        alerts.mjs  the same, asked again when the app is opened
//   plan.mjs     the roadmap, from the person's own rows       prepare.mjs getting ready for an interview
//   notes.mjs    notifications                                 support.mjs the chat with the team
//   wires.mjs    rows as the app gets them                     icons.mjs   technology names and their icons
//   import.mjs   bringing in a resume: read, confirm, undo     propose.mjs what a resume could become (pure), resume-words.mjs its words
//   rdocs.mjs    resume documents from the editor              goals.mjs   goals and their steps
//   pay.mjs      what the person is paid and wants next: read by them alone
//   skills.mjs   what the log shows of each skill, strengths   upskill.mjs what the person learns, and why
//   apply.mjs    what a person types on every application form
//   project-plan.mjs the board of a project   ideas.mjs, project-ideas.mjs   ideas for a project, by fixed rules   industries.mjs the one list
//   files.mjs    the person's files                            bucket.mjs, sign.mjs   signed addresses into their folder
//   sitechat.mjs the chat on a public page   siteask.mjs   its answers, from the published copy only
//   sitemedia.mjs, sitepicture.mjs   the pictures of a public page   siteletter.mjs   the one email it sends
//   plan-limits.mjs, plan-gate.mjs   what each plan may add, and the plan a person is on
//   interview.mjs, interview-words.mjs   practice interviews: what is asked, and what was in an answer
//   chats.mjs    saved chats with the log, and when they go     recall.mjs, ask-words.mjs   what a question finds and what is said
//   writer.mjs   help with writing: what it may cost, writer-tasks.mjs its jobs and how each is asked, writer-words.mjs plain words, model.mjs the two models
//   listings.mjs a person's projects put forward for the board   projectboard.mjs, boost-rules.mjs   the board, who stands where, counting
//   ask.mjs      ask your log: quotes, counted                 person.mjs  the person's row in the master table, and journeys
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
import { makeFetchPage, makeFetchDocument, makeFetchBoard, makeFetchHead, makeFetchIcon } from "./fetch.mjs";
import * as log from "./log.mjs";
import * as people from "./people.mjs";
import * as work from "./work.mjs";
import { active, called, firstStep } from "./usage.mjs";
import { mcp } from "./mcp.mjs";
import { oauthApi, resourceDoc, serverDoc } from "./oauth-api.mjs";
import { rest } from "./rest.mjs";
import * as tools from "./authorize.mjs";
import * as claude from "./mcp/settings.mjs";
import * as docs from "./docs.mjs";
import * as site from "./site.mjs";
import * as sitechat from "./sitechat.mjs";
import * as board from "./projectboard.mjs";
import * as listings from "./listings.mjs";
import { mediaFor as realMediaFor } from "./sitemedia.mjs";
import * as watch from "./watch.mjs";
import * as alerts from "./alerts.mjs";
import * as find from "./find.mjs";
import * as plan from "./plan.mjs";
import * as prepare from "./prepare.mjs";
import * as notes from "./notes.mjs";
import * as support from "./support.mjs";
import * as files from "./files.mjs";
import * as rdocs from "./rdocs.mjs";
import * as imports from "./import.mjs";
import * as goals from "./goals.mjs";
import * as journey from "./journey.mjs";
import * as skills from "./skills.mjs";
import * as upskill from "./upskill.mjs";
import { applyRead, applyWrite } from "./apply.mjs";
import * as pay from "./pay.mjs";
import { billingRead } from "./plan-gate.mjs";
import { ask } from "./ask.mjs";
import * as tasks from "./project-plan.mjs";
import * as ideas from "./ideas.mjs";
import * as chats from "./chats.mjs";
import { makeModel } from "./model.mjs";
import { write, writerRead } from "./writer.mjs";
import * as interview from "./interview.mjs";
import { filesFor as realFilesFor } from "./bucket.mjs";
import * as person from "./person.mjs";
import { whereOf } from "../../api/src/signals.mjs";

const json = (statusCode, obj) => ({
  statusCode,
  headers: { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" },
  body: JSON.stringify(obj),
});

// (ctx, query) for GET and (ctx, body) for POST. Each answers what goes after `ok: true`, or throws Refused.
const READ = {
  me: people.meRead, entries: (ctx, q) => log.entriesRead(ctx, { before: q.before }), export: (ctx, q) => people.exportAll(ctx, { before: q.before }), resume: people.resumeRead,
  companies: work.companiesRead, projects: work.projectsRead, skills: work.skillsRead, jobs: work.jobsRead, job: work.jobRead,
  docs: docs.docsRead, site: site.siteRead, "site-handle": site.handleRead, "site-stats": sitechat.statsRead, talks: sitechat.talksRead, talk: sitechat.talkRead, watches: watch.watchesRead, alerts: alerts.alertsRead, plan: plan.planRead, prepare: (ctx, q) => prepare.prepareRead(ctx, { jobId: q.jobId }), "prep-dates": prepare.prepDates,
  notifications: notes.notificationsRead, support: support.supportRead,
  resumes: rdocs.resumesRead, imports: imports.importsRead, "resume-doc": rdocs.resumeDocRead, files: (ctx, q) => files.filesRead(ctx, { kind: q.kind }), file: files.fileRead,
  listings: listings.listingsRead, "listing-stats": listings.statsRead, promoted: board.promotedRead,
  billing: billingRead, chats: chats.chatsRead, interviews: interview.interviewsRead, interview: interview.interviewRead, chat: (ctx, q) => chats.chatRead(ctx, { id: q.id, before: q.before }),
  project: work.projectRead, tasks: tasks.tasksRead, "project-ideas": ideas.ideasRead, goals: goals.goalsRead, journeys: journey.journeysRead, "jobs-fit": journey.jobsFit, upskill: upskill.upskillRead, "upskill-ideas": upskill.ideasRead, "skill-evidence": skills.evidenceRead, strengths: skills.strengthsRead, pay: pay.payRead, "pay-points": pay.payPoints, apply: applyRead, writer: writerRead, "claude-settings": claude.settingsRead, "claude-preview": claude.previewRead, connections: tools.connectionsRead,
};
const WRITE = {
  me: people.meWrite, "account-remove": people.accountRemove, resume: people.resumeWrite, "resume-apply": people.resumeApply,
  entry: (ctx, body) => log.entryWrite(ctx, body), "entry-remove": log.entryRemove, gifs: log.gifs, search: (ctx, body) => log.search(ctx, body), reindex: log.reindex,
  company: work.companyWrite, "company-icon": work.companyIcon, "company-remove": work.companyRemove, project: work.projectWrite, "project-remove": work.projectRemove,
  task: tasks.taskWrite, "task-remove": tasks.taskRemove, "project-idea-hide": ideas.ideaHide, "project-idea-start": ideas.ideaStart,
  skill: work.skillWrite, "skill-remove": work.skillRemove, "skill-ignore": skills.skillIgnore, strength: skills.strengthWrite, "strength-remove": skills.strengthRemove, pay: pay.payWrite, "pay-remove": pay.payRemove, "pay-next": pay.payNext, "pay-offer": pay.payOffer, apply: applyWrite, upskill: upskill.upskillWrite, "upskill-remove": upskill.upskillRemove, job: work.jobWrite, "job-remove": work.jobRemove, link: work.link,
  doc: docs.docWrite, "doc-remove": docs.docRemove, folder: docs.folderWrite, "folder-remove": docs.folderRemove,
  site: site.siteWrite, "site-publish": site.sitePublish, "site-question-remove": sitechat.questionRemove,
  "talk-reply": sitechat.talkReply, "talk-state": sitechat.talkState, "talk-read": sitechat.talkMark, "talk-remove": sitechat.talkRemove, "company-find": watch.companyFind, watch: watch.watchWrite, "watch-remove": watch.watchRemove, "watch-refresh": watch.watchRefresh, alert: alerts.alertWrite, "alert-remove": alerts.alertRemove, "alert-refresh": alerts.alertRefresh, "alert-save": alerts.alertSave, "plan-draft": journey.planDraft, "watch-check": watch.watchCheck,
  "plan-step": plan.planStep, "prepare-note": prepare.prepareNote, "prepare-questions": prepare.prepareQuestions, "jobs-find": find.jobsFind, "notifications-read": notes.notificationsMark,
  support: support.supportWrite, "support-read": support.supportMark,
  "resume-doc": rdocs.resumeDocWrite, "resume-doc-remove": rdocs.resumeDocRemove,
  "import-read": imports.importRead, "import-save": imports.importSave, "import-undo": imports.importUndo,
  "file-start": files.fileStart, "file-done": files.fileDone, "file-remove": files.fileRemove,
  ask: (ctx, body) => ask(ctx, body),   // as the app: the connector has no way to this route
  "interview-start": interview.interviewStart, "interview-answer": interview.interviewAnswer, "interview-remove": interview.interviewRemove,
  "chat-ask": chats.chatAsk, "chat-rename": chats.chatRename, "chat-remove": chats.chatRemove, "chats-remove": chats.chatsRemove,
  listing: listings.listingWrite, "listing-off": listings.listingOff, "promoted-seen": board.promotedSeen,
  signal: person.signal, write,
  goal: goals.goalWrite, "goal-step": goals.goalStep, "goal-remove": goals.goalRemove, "claude-settings": claude.settingsWrite,
  "consent-look": tools.consentLook, "consent-answer": tools.consentAnswer, "connection-remove": tools.connectionRemove, key: tools.keyWrite, "key-remove": tools.keyRemove,
  "dev-app": tools.devAppWrite, "dev-app-secret": tools.devAppSecret, "dev-app-remove": tools.devAppRemove,
};

/**
 * Several GETs in one call. A page of the app needs many things at once, and each call of its own would take one of the few places AWS gives
 * the whole account. They run side by side here with the one narrowed sign-in. Each has its own answer, so one that fails spoils nothing.
 */
const ALONE = ["export"];   // too large to share an answer
async function readMany(ctx, body, route) {
  const list = body.get;
  if (!Array.isArray(list) || !list.length || list.length > LIMITS.readsAtOnce || list.some((p) => typeof p !== "string" || p.length > 600)) throw new Refused("Invalid request.", 400);
  return { answers: await Promise.all(list.map(async (path) => {
    const [name, query] = path.replace(/^\//, "").split(/\?(.*)/s);
    if (!Object.hasOwn(READ, name) || ALONE.includes(name)) return { status: 400, body: { ok: false, error: "Unknown route." } };
    return route(name, () => READ[name](ctx, Object.fromEntries(new URLSearchParams(query || ""))));
  })) };
}

const same = (a, b) => { const x = Buffer.from(typeof a === "string" ? a : ""), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

/** Everything but `jwks` has a real default; tests pass their own. */
export const makeHandler = ({ jwks, tableFor = scope.tableFor, publicTable = scope.publicTable, signalsTable = scope.publicTable, embed = makeEmbed(), model = makeModel(), gifSearch = searchGiphy, fetchPage = makeFetchPage(), fetchDocument = makeFetchDocument(), fetchBoard = makeFetchBoard(), fetchHead = makeFetchHead(), fetchIcon = makeFetchIcon(), filesFor = realFilesFor, mediaFor = realMediaFor, letter, captcha } = {}) => async (event) => {
  const method = event?.requestContext?.http?.method || "GET";
  const path = (event?.rawPath || "/").replace(/\/+$/, "");
  const route = path.slice(path.lastIndexOf("/") + 1);
  const deps = { embed, model, gifSearch, fetchPage, fetchDocument, fetchBoard, fetchHead, fetchIcon, letter, captcha };

  // The connector's own way in (infra/create-connector.sh): CloudFront adds a header only it knows.
  const edge = process.env.EDGE_SECRET;
  if (edge && !same(event?.headers?.["x-fmw-edge"], edge)) return json(401, { ok: false, error: "Sign in again." });
  // What other tools call by themselves: how to sign in, the connector, and the REST addresses. None of them reads x-fmw-token.
  if (method === "GET" && path.includes("/.well-known/oauth-protected-resource")) return resourceDoc();
  if (method === "GET" && path.includes("/.well-known/oauth-authorization-server")) return serverDoc();
  if (path.startsWith("/api/oauth/")) return oauthApi(event, path.slice(11), { tableFor });
  if (path.startsWith("/api/v1/")) return rest(event, path.slice(8), { tableFor, deps });
  if (route === "mcp") return mcp(event, { tableFor, deps });
  if (process.env.CONNECTOR_ONLY) return json(400, { ok: false, error: "Unknown route." });   // that way in serves the lines above and nothing else

  if (method !== "GET" && method !== "POST") return json(405, { ok: false, error: "Method not allowed" });

  // A published page, for anyone: no token is read, no person is taken on, and the function's own
  // sign-in can read nothing but the one row a handle names (site.mjs).
  if (method === "GET" && (route === "public" || route === "public-projects")) {
    try {
      const out = route === "public" ? await site.publicRead(publicTable(), event?.queryStringParameters || {}) : await board.boardRead(publicTable());   // the project board: approved cards and nothing else
      called(`GET ${route}`);
      return { ...json(200, { ok: true, ...out }), headers: { "content-type": "application/json", "cache-control": `public, max-age=${route === "public" ? LIMITS.publicCacheSeconds : LIMITS.boardSeconds}`, "x-content-type-options": "nosniff" } };
    } catch (err) {
      if (err instanceof Refused) return json(err.status, { ok: false, error: err.message });
      console.error("app error", route, err?.name || "error");
      return json(500, { ok: false, error: "That did not work. Try again." });
    }
  }

  // A visitor of a published page asks it something or writes to its person. No token is read and no person is
  // taken on: the function's own sign-in has no way to anyone's rows (sitechat.mjs).
  if (method === "POST" && (Object.hasOwn(sitechat.OPEN, route) || route === "public-project-seen")) {
    try {
      const text = event.isBase64Encoded ? Buffer.from(event.body || "", "base64").toString("utf8") : (event.body || "{}");
      let body = null;
      if (text.length <= LIMITS.visitorBytes) try { body = JSON.parse(text); } catch { /* said below */ }
      if (!body || typeof body !== "object" || Array.isArray(body)) return json(400, { ok: false, error: "Invalid request." });
      const out = route === "public-project-seen" ? await board.seen(publicTable(), event, body) : await sitechat.visitor(route, publicTable(), event, deps, body);
      called(`POST ${route}`);
      return json(200, { ok: true, ...out });
    } catch (err) {
      if (err instanceof Refused) return json(err.status, { ok: false, error: err.message, ...err.more });
      console.error("app error", route, err?.name || "error");
      return json(500, { ok: false, error: "That did not work. Try again." });
    }
  }

  const who = await checkToken(event?.headers?.["x-fmw-token"], { clients: [APP_CLIENT], jwks });
  // No was pressed: the rows of that browser go, signed in or not (person.mjs).
  if (method === "POST" && route === "forget-visitor") {
    try {
      const email = who && scope.SUB.test(who.sub) ? scope.personEmail(who) : "";
      const out = await person.forget(signalsTable(), JSON.parse(String(event.body || "{}").slice(0, 1000)) || {}, email ? { db: await tableFor(who.sub, email), person: email } : null);
      return json(200, { ok: true, ...out });
    } catch (err) {
      if (err instanceof Refused || err instanceof SyntaxError) return json(400, { ok: false, error: "Invalid request." });
      console.error("app error", route, err?.name || "error");
      return json(500, { ok: false, error: "That did not work. Try again." });
    }
  }
  if (!who || !scope.SUB.test(who.sub)) return json(401, { ok: false, error: "Sign in again." });
  const sub = who.sub;

  try {
    const run = method === "POST" && route === "read" ? readMany : Object.hasOwn(method === "GET" ? READ : WRITE, route) ? (method === "GET" ? READ : WRITE)[route] : null;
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
    const email = scope.personEmail(who);
    const db = await tableFor(sub, email);
    await active(db, sub);
    let folder, shelf;
    // `files()` is the files bucket as this one person (null while files are off), asked for once and only when a route needs it
    const ctx = { db, sub, deps, email: who.email, files: () => (folder ||= filesFor(sub)), media: () => (shelf ||= mediaFor(sub)), own: publicTable, tableFor, person: email, where: whereOf(event), signals: signalsTable };   // the address is used by the support chat only, and never logged
    if (method === "POST" && route === "read") {
      return json(200, { ok: true, ...await readMany(ctx, input, async (name, work) => {
        try {
          const out = await work();
          if (name === "me") await person.opened(ctx, out);
          called(`GET ${name}`);
          return { status: 200, body: { ok: true, ...out } };
        } catch (err) {
          if (err instanceof Refused) return { status: err.status, body: { ok: false, error: err.message, ...err.more } };
          console.error("app error", name, err?.name || "error");
          return { status: 500, body: { ok: false, error: "That did not work. Try again." } };
        }
      }) });
    }
    const out = await run(ctx, input);
    if (method === "GET" && route === "me") await person.opened(ctx, out);
    if (method === "POST") await site.refresh(ctx, route, input);   // a published page follows what it was made from
    if (method === "POST") await listings.follow(ctx, route);          // and so does the project board
    if (method === "POST") await firstStep(db, sub, route);
    called(`${method} ${route}`);
    return json(200, { ok: true, ...out });
  } catch (err) {
    if (err instanceof Refused) return json(err.status, { ok: false, error: err.message, ...err.more });
    console.error("app error", route, err?.name || "error");
    return json(500, { ok: false, error: "That did not work. Try again." });
  }
};
export const handler = makeHandler();
