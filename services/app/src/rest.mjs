// /api/v1: a few plain addresses for scripts and other apps, with the same tokens and API keys as the connector.
// Nothing is read or written here. Each address is another name for one of the connector's tools, run through
// the same gate (mcp/act.mjs), so private entries stay out and hidden names stay hidden here too.
// docs/integrations.md is the guide; `/api/v1/openapi.json` is made from the table below.
import { LIMITS } from "./limits.mjs";
import { Refused } from "./check.mjs";
import { challenge, ISSUER } from "./oauth.mjs";
import { on } from "./credential.mjs";
import { caller } from "./bearer.mjs";
import { active } from "./usage.mjs";
import { TOOLS } from "./mcp/tools.mjs";
import { allowedFor, act } from "./mcp/act.mjs";

const tool = (name) => TOOLS.find((t) => t.name === name);
const only = (...keys) => (o) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));
const FILTERS = ["q", "kind", "tag", "project", "from", "to"];

/** `more`: a second tool for the same address, used when one of `when` is asked for. `pick`: the part of the answer to give. */
const ROUTES = [
  { method: "GET", path: "me", tool: "get_overview", pick: only("profile", "canWrite"), says: "The person's profile, and whether this token may write." },
  { method: "GET", path: "overview", tool: "get_overview", says: "A short map of everything." },
  { method: "GET", path: "search", tool: "search", says: "Searches the log, projects, resumes and saved jobs at once, by meaning and by words." },
  { method: "GET", path: "evidence", tool: "get_evidence", takes: ["jobId", "perPoint"], says: "Everything a saved job asks for, each point with what proves it in the log, projects and resumes." },
  { method: "GET", path: "entries", tool: "list_entries", more: "search_log", when: FILTERS, says: "The work log, newest written first (before, limit). With q or a filter it searches instead (limit)." },
  { method: "POST", path: "entries", tool: "add_entry", says: "Adds one entry." },
  { method: "PATCH", path: "entries/{id}", tool: "update_entry", says: "Changes the fields sent on one entry." },
  { method: "DELETE", path: "entries/{id}", tool: "remove_entry", says: "Removes an entry a connected tool added in the last 24 hours." },
  { method: "GET", path: "projects", tool: "list_projects", says: "Companies and projects." },
  { method: "GET", path: "projects/{id}", tool: "get_project", says: "One project in full." },
  { method: "GET", path: "skills", tool: "get_learning", takes: [], pick: only("skills", "learning"), says: "Skills, and skills to learn." },
  { method: "GET", path: "goals", tool: "get_learning", pick: only("goals", "page", "pages", "total"), says: "Goals with their steps." },
  { method: "GET", path: "jobs", tool: "list_jobs", says: "Saved jobs and followed companies." },
  { method: "GET", path: "jobs/{id}", tool: "get_job", says: "One saved job in full." },
  { method: "GET", path: "resumes", tool: "list_resumes", says: "Resumes." },
  { method: "GET", path: "resumes/{id}", tool: "get_resume", says: "One resume as plain text." },
  { method: "POST", path: "resumes/{id}", tool: "save_tailored_resume", says: "Saves a changed copy of a resume, for example for one job. The one it is made from stays as it is." },
];

const reply = (statusCode, obj, more) => ({ statusCode, headers: { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff", ...more }, body: JSON.stringify(obj) });
const fails = (status, error, message, more) => reply(status, { error, message }, more);

/** The address and method asked for: a route and the id in it. */
function find(method, path) {
  const [name, id, extra] = path.split("/");
  if (extra !== undefined || (id !== undefined && !/^[\w-]{1,64}$/.test(id))) return {};
  const at = ROUTES.filter((r) => r.path === (id === undefined ? name : `${name}/{id}`));
  return { route: at.find((r) => r.method === method), id, allow: at.map((r) => r.method).join(", ") };
}
/** A query as arguments: numbers where the tool takes a number. Anything the tool does not take, it refuses by name. */
const fromQuery = (query, input) => Object.fromEntries(Object.entries(query || {}).map(([k, v]) => [k, Object.hasOwn(input, k) && input[k].type === "integer" && /^\d{1,6}$/.test(v) ? Number(v) : v]));
function fromBody(event) {
  const text = event.isBase64Encoded ? Buffer.from(event.body || "", "base64").toString("utf8") : (event.body || "");
  if (text.length > LIMITS.bodyBytes) return null;
  try { const o = JSON.parse(text); return o && typeof o === "object" && !Array.isArray(o) ? o : null; } catch { return null; }
}

/** One request. `path` is what follows /api/v1/. */
export async function rest(event, path, { tableFor, deps }) {
  const method = event?.requestContext?.http?.method || "GET";
  if (path === "openapi.json") return method === "GET" ? reply(200, openapi(), { "cache-control": "public, max-age=3600" }) : fails(405, "method_not_allowed", "Send a GET.", { allow: "GET" });
  if (!on()) return fails(400, "not_available", "This is not switched on.");
  const { route, id, allow } = find(method, path);
  if (!route) return allow ? fails(405, "method_not_allowed", `This address takes ${allow}.`, { allow }) : fails(400, "unknown_address", "There is nothing at this address. See /api/v1/openapi.json.");
  let base, who;
  try {
    const from = await caller(event, tableFor);
    who = from.who;
    if (!who) return fails(401, "invalid_token", "Send an API key or an access token: Authorization: Bearer ...", { "www-authenticate": challenge(from.sent) });
    const query = event.queryStringParameters || {}, reads = method === "GET", t = tool(route.more && route.when.some((k) => Object.hasOwn(query, k)) ? route.more : route.tool);
    let args = {};
    if (reads) {
      args = fromQuery(query, t.input);
      if (route.takes && Object.keys(args).some((k) => !route.takes.includes(k))) throw new Refused(route.takes.length ? `This address takes: ${route.takes.join(", ")}.` : "This address takes nothing after the ?.", 400);
    } else if (method !== "DELETE") {
      args = fromBody(event);
      if (!args) return fails(400, "invalid_request", "Send a JSON object, up to 16 KB.");
    }
    if (id !== undefined) { if (Object.hasOwn(args, "id")) return fails(400, "invalid_request", "The id goes in the address only."); args = { ...args, id }; }
    else if (!reads && Object.hasOwn(args, "id")) return fails(400, "invalid_request", "A new entry has no id yet.");
    base = { db: await tableFor(who.sub), sub: who.sub, deps, source: "api" };
    await active(base.db, who.sub);
    const out = await act(base, await allowedFor(base, who), t, args, "v1");
    if (out.isError) return fails(out.status || 422, out.code || "refused", out.data);
    return reply(method === "POST" ? 201 : 200, route.pick ? route.pick(out.data) : out.data);
  } catch (err) {
    if (err instanceof Refused) return fails(err.status, err.status === 429 ? "too_many_requests" : "refused", err.message);
    console.error("v1 error", route.tool, err?.name || "error");
    return fails(500, "server_error", "That did not work. Try again.");
  }
}

let made;
/** The table above in the form other programs read (OpenAPI 3.1). Arguments come from the tools, so the two cannot drift apart. */
export function openapi() {
  if (made) return made;
  const paths = {}, bad = { description: "What went wrong, in one plain line.", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } };
  for (const r of ROUTES) {
    const input = r.takes ? only(...r.takes)(tool(r.tool).input) : { ...tool(r.tool).input, ...(r.more ? tool(r.more).input : {}) }, required = (tool(r.tool).required || []).filter((k) => k !== "id");
    const { id, ...rest } = input, path = r.path.includes("{id}");
    (paths[`/${r.path}`] ||= {})[r.method.toLowerCase()] = {
      operationId: `${r.method.toLowerCase()}_${r.path.replace("/{id}", "_one")}`, summary: r.says, security: [{ bearer: [] }, { oauth: [r.method === "GET" ? "read" : "write"] }],
      parameters: [...(path ? [{ name: "id", in: "path", required: true, schema: { type: "string" } }] : []), ...(r.method === "GET" ? Object.entries(rest).map(([name, { description, ...schema }]) => ({ name, in: "query", ...(description ? { description } : {}), schema })) : [])],
      ...(["POST", "PATCH"].includes(r.method) ? { requestBody: { required: true, content: { "application/json": { schema: { type: "object", properties: rest, ...(required.length ? { required } : {}), additionalProperties: false } } } } } : {}),
      responses: { [r.method === "POST" ? 201 : 200]: { description: "Done.", content: { "application/json": { schema: { type: "object" } } } }, 400: bad, 401: bad, 422: bad, 429: bad },
    };
  }
  return made = {
    openapi: "3.1.0", info: { title: "Flexmywork", version: "1", description: "Your own work log, for your own scripts and apps. Names you hide stay hidden here, and entries marked Personal are left out." }, servers: [{ url: `${ISSUER}/api/v1` }], paths,
    components: {
      schemas: { Error: { type: "object", required: ["error", "message"], properties: { error: { type: "string" }, message: { type: "string" } } } },
      securitySchemes: { bearer: { type: "http", scheme: "bearer", description: "An API key or an access token." },
        oauth: { type: "oauth2", flows: { authorizationCode: { authorizationUrl: `${ISSUER}/authorize`, tokenUrl: `${ISSUER}/api/oauth/token`, refreshUrl: `${ISSUER}/api/oauth/token`, scopes: { read: "Read", write: "Add and change" } }, clientCredentials: { tokenUrl: `${ISSUER}/api/oauth/token`, scopes: { read: "Read your own data", write: "Add to and change your own data" } } } } },
    },
  };
}
