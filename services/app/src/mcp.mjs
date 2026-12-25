// The Claude connector: a remote MCP server at /api/mcp, so a person can add to their log and read it
// from Claude. Streamable HTTP, stateless, JSON answers. There is no side door: every tool runs as the
// signed-in person, in their own private space, through the same functions, limits and key check as the
// app. What goes back to the assistant is filtered here first: private entries are left out, and the
// names of confidential companies and their projects are replaced (docs/architecture.md).
import { ISSUER } from "../../api/src/token.mjs";
import { LIMITS } from "./limits.mjs";
import { Refused, KINDS } from "./check.mjs";
import { SUB } from "./scope.mjs";
import { all } from "./store.mjs";
import { checkBearer } from "./bearer.mjs";
import { entryWrite, entriesRead, search, work } from "./log.mjs";
import { meRead } from "./people.mjs";
import { active, called } from "./usage.mjs";

const ORIGIN = (process.env.APP_ORIGIN || "https://app.flexmywork.com").replace(/\/+$/, "");
export const RESOURCE = `${ORIGIN}/api/mcp`;
const METADATA = `${ORIGIN}/.well-known/oauth-protected-resource/api/mcp`;
const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];   // newest first

const headers = { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" };
const reply = (statusCode, obj, more) => ({ statusCode, headers: { ...headers, ...more }, body: obj === undefined ? "" : JSON.stringify(obj) });

/** OAuth protected resource metadata (RFC 9728): tells a client that the user pool signs people in for this server. */
export const metadata = () => reply(200, { resource: RESOURCE, authorization_servers: [ISSUER], bearer_methods_supported: ["header"], scopes_supported: ["openid"], resource_name: "Flexmywork" },
  { "cache-control": "public, max-age=3600" });

// ---- What the assistant sees ----
const short = (text, max) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
function entryLine(e, w) {
  const project = e.projectId ? w.projects.find((p) => p.id === e.projectId)?.name : e.project;
  const notes = [e.tags.length ? e.tags.map((t) => `#${t}`).join(" ") : "", project ? `project: ${w.hide(project)}` : "", `id: ${e.id}`].filter(Boolean).join("; ");
  return `- ${e.date} [${e.kind}] ${short(w.hide(e.text).replace(/\s*\n\s*/g, " "), 600)} (${notes})`;
}
const text = (v) => (typeof v === "string" ? v : undefined);

const TOOLS = [
  {
    name: "add_entry", title: "Add to the work log",
    description: "Add one entry to the person's Flexmywork work log: what they did, learned or helped with, in their own words. Write only what the person said happened; never invent. Leave out secrets, customer names and anything confidential.",
    inputSchema: { type: "object", required: ["text"], additionalProperties: false, properties: {
      text: { type: "string", maxLength: LIMITS.entryText, description: "What was done, in one to three plain sentences." },
      kind: { type: "string", enum: KINDS, description: "shipped (default), learned or helped." },
      tags: { type: "array", items: { type: "string" }, maxItems: LIMITS.tags, description: "Short tags: letters, numbers and dashes." },
      project: { type: "string", maxLength: LIMITS.project, description: "The project's name, if the person named one." },
      date: { type: "string", description: "The day it happened, yyyy-mm-dd. Default: today." } } },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    async run(ctx, a) {
      const w = await work(ctx), name = text(a.project)?.trim();
      const known = name && w.projects.find((p) => p.name.toLowerCase() === name.toLowerCase());
      const { entry } = await entryWrite(ctx, { text: a.text, kind: a.kind, tags: a.tags, date: a.date, ...(known ? { projectId: known.id } : name ? { project: name } : {}) }, "claude");
      return `Added to the log.\n${entryLine(entry, w)}`;
    },
  },
  {
    name: "search_log", title: "Search the work log",
    description: "Find entries in the person's work log by meaning and by words. Use it before answering anything about what the person has done. Private entries are never returned.",
    inputSchema: { type: "object", additionalProperties: false, properties: {
      q: { type: "string", maxLength: LIMITS.searchQuery, description: "What to look for. Leave out to list the newest entries that match the filters." },
      kind: { type: "string", enum: KINDS }, tag: { type: "string" }, project: { type: "string", description: "A project's name." },
      from: { type: "string", description: "yyyy-mm-dd" }, to: { type: "string", description: "yyyy-mm-dd" },
      limit: { type: "integer", minimum: 1, maximum: LIMITS.searchLimit, description: "Default 10." } } },
    annotations: { readOnlyHint: true, openWorldHint: false },
    async run(ctx, a) {
      const w = await work(ctx), name = text(a.project)?.trim();
      const known = name && w.projects.find((p) => p.name.toLowerCase() === name.toLowerCase());
      const out = await search(ctx, { q: a.q, kind: a.kind, tag: a.tag, from: a.from, to: a.to, limit: a.limit, projectId: known ? known.id : undefined },
        { assistant: true, projectName: known ? undefined : name || undefined });
      if (!out.results.length) return "Nothing in the log matches.";
      return `${out.results.length} ${out.results.length === 1 ? "entry" : "entries"}, best match first (matched by ${out.mode}).\n${out.results.map((r) => entryLine(r.entry, w)).join("\n")}`;
    },
  },
  {
    name: "list_entries", title: "List recent entries",
    description: "List the person's work log entries, newest first, a page at a time. Private entries are never returned.",
    inputSchema: { type: "object", additionalProperties: false, properties: {
      before: { type: "string", description: "The id given as the next page by the last call." },
      limit: { type: "integer", minimum: 1, maximum: LIMITS.page, description: "Default 20." } } },
    annotations: { readOnlyHint: true, openWorldHint: false },
    async run(ctx, a) {
      if (a.limit !== undefined && (!Number.isInteger(a.limit) || a.limit < 1 || a.limit > LIMITS.page)) throw new Refused(`Ask for 1 to ${LIMITS.page} entries.`);
      const w = await work(ctx), out = await entriesRead(ctx, { before: a.before, limit: a.limit || 20 });
      const shown = out.entries.filter((e) => !e.private);   // left out here, before anything reaches the assistant
      return [shown.length ? shown.map((e) => entryLine(e, w)).join("\n") : "No entries on this page.", out.next ? `More: call again with before="${out.next}".` : "That is the end of the log."].join("\n");
    },
  },
  {
    name: "get_profile", title: "Read the profile",
    description: "The person's name, headline, target role, companies, projects and skills, as they wrote them in Flexmywork.",
    inputSchema: { type: "object", additionalProperties: false, properties: {} },
    annotations: { readOnlyHint: true, openWorldHint: false },
    async run(ctx) {
      const [me, w, skills] = await Promise.all([meRead(ctx), work(ctx), all(ctx.db, ctx.sub, "SKILL#")]);
      const company = (c) => (c.confidential === true ? c.alias || "a confidential company" : c.name);
      const lines = [
        `Name: ${me.name || "(not set)"}`, me.headline && `Headline: ${w.hide(me.headline)}`, me.targetRole && `Wants to be: ${w.hide(me.targetRole)}`, me.place && `Place: ${me.place}`,
        me.about && `About: ${short(w.hide(me.about).replace(/\s*\n\s*/g, " "), 600)}`, `Entries in the log: ${me.counts.entries}`,
        w.companies.length && `Companies:\n${[...w.companies].sort((a, b) => (b.start || "").localeCompare(a.start || "")).map((c) => `- ${[c.role, company(c)].filter(Boolean).join(" at ")}${c.start ? ` (${c.start} to ${c.end || "now"})` : ""}`).join("\n")}`,
        w.projects.length && `Projects:\n${[...w.projects].sort((a, b) => a.name.localeCompare(b.name)).map((p) => `- ${w.hide(p.name)}${p.about && !w.secret.has(p.id) ? `: ${short(w.hide(p.about).replace(/\s*\n\s*/g, " "), 200)}` : ""}`).join("\n")}`,
        skills.length && `Skills: ${skills.sort((a, b) => a.name.localeCompare(b.name)).map((s) => s.name + (s.wantToLearn ? " (wants to learn)" : s.level ? ` (${s.level})` : "")).join(", ")}`,
      ];
      return lines.filter(Boolean).join("\n");
    },
  },
];
const listed = TOOLS.map(({ run, ...t }) => t);

const rpc = (id, result) => reply(200, { jsonrpc: "2.0", id, result });
const rpcError = (status, id, code, message) => reply(status, { jsonrpc: "2.0", id: id ?? null, error: { code, message } });

/** One request to /api/mcp. `jwks` and `tableFor` are passed on from makeHandler. */
export async function mcp(event, { jwks, tableFor, deps }) {
  const method = event?.requestContext?.http?.method || "GET";
  if (method !== "POST") return reply(405, { ok: false, error: "Method not allowed" }, { allow: "POST" });   // no event stream: this server only answers

  const bearer = String(event?.headers?.authorization || "").match(/^Bearer\s+(\S+)$/i)?.[1];
  const who = await checkBearer(bearer, { client: process.env.CONNECTOR_CLIENT, jwks });
  if (!who || !SUB.test(who.sub)) return reply(401, { ok: false, error: "Sign in to Flexmywork to use the connector." }, { "www-authenticate": `Bearer resource_metadata="${METADATA}"` });
  const sub = who.sub;

  let msg;
  try {
    const raw = event.isBase64Encoded ? Buffer.from(event.body || "", "base64").toString("utf8") : (event.body || "");
    if (raw.length > LIMITS.bodyBytes) throw new Error("too large");
    msg = JSON.parse(raw);
  } catch { return rpcError(400, null, -32700, "Parse error"); }
  if (!msg || typeof msg !== "object" || Array.isArray(msg) || msg.jsonrpc !== "2.0") return rpcError(400, null, -32600, "One JSON-RPC 2.0 message at a time.");
  if (typeof msg.method !== "string" || msg.id === undefined || msg.id === null) return reply(202);   // a notification or a reply: nothing to answer

  const { id, params = {} } = msg;
  if (msg.method === "initialize") {
    return rpc(id, {
      protocolVersion: VERSIONS.includes(params?.protocolVersion) ? params.protocolVersion : VERSIONS[0],
      capabilities: { tools: {} }, serverInfo: { name: "flexmywork", title: "Flexmywork", version: "0.1.0" },
      instructions: "Flexmywork is the person's work log: dated entries of what they really did. Search it before answering questions about their work, cite what you find, and never add an entry the person did not ask for or describe.",
    });
  }
  if (msg.method === "ping") return rpc(id, {});
  if (msg.method === "tools/list") return rpc(id, { tools: listed });
  if (msg.method !== "tools/call") return rpcError(200, id, -32601, "Method not found");

  const tool = TOOLS.find((t) => t.name === params?.name);
  if (!tool) return rpcError(200, id, -32602, "Unknown tool");
  const args = params.arguments && typeof params.arguments === "object" && !Array.isArray(params.arguments) ? params.arguments : {};
  try {
    const db = await tableFor(sub);
    await active(db, sub);
    const said = await tool.run({ db, sub, deps }, args);
    called(`mcp ${tool.name}`);
    return rpc(id, { content: [{ type: "text", text: said }], isError: false });
  } catch (err) {
    if (!(err instanceof Refused)) console.error("mcp error", tool.name, err?.name || "error");
    return rpc(id, { content: [{ type: "text", text: err instanceof Refused ? err.message : "That did not work. Try again." }], isError: true });
  }
}
