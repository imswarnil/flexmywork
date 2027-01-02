// The activity log: what was done in the console, and when. The token and group are checked in
// handler.mjs before any of this runs.
//
// One row per change, `#act#<time>#<id>`, in the table the rest of the console uses. A row holds the
// action, the kind of thing it was done to, the time and sometimes a count. Never an address, a name, a
// subject or any words that were written: who did it is always the owner, and what it was done to is only
// named by its kind. Rows older than half a year are deleted when the log is read.
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, DeleteCommand, ScanCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { randomBytes } from "node:crypto";

const TABLE = process.env.TABLE_NAME || "flexmywork-newsletter";
const PREFIX = "#act#", KEEP_DAYS = 180, MAX_SHOWN = 400, MAX_SWEEP = 25;
const QUIET_MS = 10 * 60000;   // a draft saves itself every few seconds: one line for that, not hundreds

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });
const json = (statusCode, obj) => ({ statusCode, headers: { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" }, body: JSON.stringify(obj) });
const count = (n) => (Number.isInteger(n) && n >= 0 && n < 1e7 ? n : undefined);

// route: (body, result) => [action, kind, count?, quiet?], or null for a call that is not worth a line.
// `action` is a fixed word from this file. Nothing typed by anyone is ever put in it.
const SWITCH = { emails: "all email", welcome: "the welcome email", contactNotice: "the contact notice" };
const BULK = { "add-segment": "Added a label to users", "remove-segment": "Took a label off users", unsubscribe: "Unsubscribed users", delete: "Deleted users" };
const NAMES = {
  email: (b) => [`${b.on ? "Started" : "Stopped"} ${SWITCH[b.key] || "an email"}`, "email"],
  message: (b) => [b.status === "done" ? "Moved a message to Done" : "Moved a message back to the inbox", "message"],
  "message-reply": (b) => [b.done === true ? "Answered a message and closed it" : "Answered a message", "message"],
  "wall-remove": () => ["Took a guestbook note down", "guestbook"],
  "project-decide": (b) => [b.do === "approve" ? "Put a project on the board" : b.do === "hide" ? "Took a project off the board" : "Refused a project for the board", "project"],
  person: (b) => [["name", "plan", "tags", "note_owner"].some((k) => b[k] !== undefined) && b.status === undefined ? "Changed what we know about a user" : b.status === "unsubscribed" ? "Unsubscribed a user" : b.status === "active" ? "Subscribed a user again" : "Changed what a user gets", "user"],
  "person-remove": () => ["Deleted a user", "user"],
  "person-email": (b) => (b.test === true ? ["Sent a test email to yourself", "template"] : ["Wrote to one person", "user"]),
  owner: () => ["Changed the name you sign with", "email"],
  "people-bulk": (b, r) => [BULK[b.action] || "Changed users", "user", r.done],
  "people-export": (b, r) => ["Exported the list as a file", "user", r.rows],
  "people-saved": () => ["Changed the saved segments", "user", undefined, true],
  campaign: () => ["Saved a newsletter draft", "newsletter", undefined, true],
  "campaign-test": () => ["Sent a newsletter test to yourself", "newsletter"],
  "campaign-send": (b, r) => (r.done ? ["Sent a newsletter", "newsletter", r.sent] : null),
  "campaign-remove": () => ["Deleted a newsletter draft", "newsletter"],
  "campaign-archive": (b) => [b.on === false ? "Took a newsletter out of the archive" : "Archived a newsletter", "newsletter"],
  "signin-email": (b) => [b.reset === true ? "Put the sign-in email back as it came" : "Changed the sign-in email", "template"],
  "signin-email-test": () => ["Sent a test of the sign-in email to yourself", "template"],
  content: () => ["Saved the roadmap and changelog", "roadmap", undefined, true],
  upload: () => ["Uploaded a picture", "picture"],
  "media-alt": () => ["Changed the words of a picture", "picture", undefined, true],
  "media-remove": () => ["Deleted a picture", "picture"],
  template: (b) => [b.reset === true ? "Put an email back as it came" : "Changed the words of an email", "template"],
  "template-test": () => ["Sent a test email to yourself", "template"],
  "post-import": () => ["Moved a post in from the repository", "post"],
  post: (b) => (b.status === "published" ? ["Published or changed a live post", "post"] : ["Saved a post draft", "post", undefined, true]),
  "post-remove": () => ["Deleted a post", "post"],
  "site-rebuild": (b, r) => r.asked !== false && ["Asked for the site to be rebuilt", "site"],
  "support-reply": () => ["Answered a support thread", "support"],
  "support-close": () => ["Closed a support thread", "support"],
  "account-invite": (b) => [b.again === true ? "Sent an invitation again" : "Invited a person", "account"],
  "account-disable": () => ["Disabled an account", "account"],
  "account-enable": () => ["Enabled an account", "account"],
  "account-remove": () => ["Removed an account", "account"],
  "case-reply": () => ["Answered a case and closed it", "case"],
  "case-close": () => ["Closed a case", "case"],
  "case-reopen": () => ["Opened a case again", "case"],
  "case-set": (b) => [b.caseNote !== undefined ? "Changed the note on a case" : "Sorted a case", "case", undefined, true],
  answers: () => ["Changed the saved answers", "case", undefined, true],
  "template-save": (b) => [b.id ? "Changed a template" : "Made a template", "template", undefined, !!b.id],
  "template-copy": () => ["Copied a template", "template"],
  "template-archive": (b) => [b.on === false ? "Took a template out of the archive" : "Archived a template", "template"],
  "template-remove": () => ["Deleted a template or put it back as it came", "template"],
  "template-try": () => ["Sent a test email to yourself", "template"],
  "component-save": (b) => [b.id ? "Changed a saved piece" : "Saved a piece to use again", "template", undefined, !!b.id],
  "component-remove": () => ["Deleted a saved piece", "template"],
  "journey-save": (b) => [b.id ? "Changed an email journey" : "Made an email journey", "journey", undefined, !!b.id],
  "journey-switch": (b, r) => [b.on ? "Turned an email journey on" : "Turned an email journey off", "journey", r.waiting || undefined],
  "journey-copy": () => ["Copied an email journey", "journey"],
  "journey-remove": () => ["Deleted an email journey", "journey"],
  card: (b) => [b.id ? "Changed a roadmap card" : "Added a roadmap card", "roadmap", undefined, !!b.id],
  "card-remove": () => ["Deleted a roadmap card", "roadmap"],
  "card-done": () => ["Marked a roadmap card as done", "roadmap"],
  "card-undo": () => ["Took a roadmap card back from done", "roadmap"],
  "cards-place": () => ["Moved cards on the canvas", "roadmap", undefined, true],
  "media-set": () => ["Sorted the library", "picture", undefined, true],
  "media-video": () => ["Added or changed a video in the library", "picture"],
  "media-video-remove": () => ["Took a video out of the library", "picture"],
  lead: (b) => [b.stage === "dnc" ? "Marked someone as do not contact" : b.id ? "Changed a lead" : "Added a lead", "lead", undefined, !!b.id && b.stage !== "dnc"],
  "lead-mark": () => ["Noted that you wrote to a lead", "lead"],
  "lead-note": () => ["Added a note to a lead", "lead"],
  "lead-remove": () => ["Deleted a lead", "lead"],
  issue: (b) => [b.id ? "Changed a planning card" : "Added a planning card", "planning", undefined, !!b.id],
  "issues-add": (b, r) => ["Added planning cards", "planning", r.issues?.length],
  "issue-move": () => ["Moved a planning card", "planning", undefined, true],
  "issue-note": () => ["Added a note to a planning card", "planning"],
  "issue-remove": () => ["Deleted a planning card", "planning"],
};
export const KINDS = [...new Set(["email", "message", "guestbook", "user", "newsletter", "template", "roadmap", "picture", "post", "site", "support", "account", "case", "journey", "lead", "project", "planning"])];

const last = new Map();
export const forget = () => last.clear();   // for tests

/** Writes one line for a change that worked. It never throws: a line that cannot be written must not undo the change. */
export async function record(route, body, result) {
  try {
    const made = NAMES[route]?.(body || {}, result || {});
    if (!made) return false;
    const [action, kind, n, quiet] = made, now = Date.now();
    if (quiet && now - (last.get(action) || 0) < QUIET_MS) return false;
    last.set(action, now);
    const at = new Date(now).toISOString();
    await db.send(new UpdateCommand({
      TableName: TABLE, Key: { email: `${PREFIX}${at}#${randomBytes(3).toString("hex")}` },
      UpdateExpression: "SET #a = :a, #k = :k, #t = :t" + (count(n) === undefined ? "" : ", #n = :n"),
      ExpressionAttributeNames: { "#a": "action", "#k": "kind", "#t": "at", ...(count(n) === undefined ? {} : { "#n": "n" }) },
      ExpressionAttributeValues: { ":a": action, ":k": kind, ":t": at, ...(count(n) === undefined ? {} : { ":n": count(n) }) },
    }));
    return true;
  } catch (err) { console.error("activity error", err?.name || "error"); return false; }
}

/** Every line, newest first. `sweep: false` only reads. */
export async function activityRows({ sweep = false } = {}) {
  const items = [];
  let start;
  do {
    const page = await db.send(new ScanCommand({ TableName: TABLE, FilterExpression: "begins_with(email, :p)", ExpressionAttributeValues: { ":p": PREFIX }, ExclusiveStartKey: start }));
    items.push(...(page.Items || []));
    start = page.LastEvaluatedKey;
  } while (start);
  const edge = new Date(Date.now() - KEEP_DAYS * 86400000).toISOString();
  if (sweep) for (const old of items.filter((r) => String(r.at) < edge).slice(0, MAX_SWEEP)) {
    try { await db.send(new DeleteCommand({ TableName: TABLE, Key: { email: old.email } })); } catch (err) { console.error("activity sweep error", err?.name || "error"); break; }
  }
  return items.filter((r) => String(r.at) >= edge && typeof r.action === "string").sort((a, b) => String(b.at).localeCompare(String(a.at)))
    .map((r) => ({ at: r.at, action: r.action, kind: KINDS.includes(r.kind) ? r.kind : "site", ...(count(r.n) === undefined ? {} : { n: r.n }) }));
}
export async function activityList() {
  const rows = await activityRows({ sweep: true });
  return json(200, { ok: true, items: rows.slice(0, MAX_SHOWN), more: rows.length > MAX_SHOWN, keptDays: KEEP_DAYS });
}
