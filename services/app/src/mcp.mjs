// The Claude connector: a remote MCP server at /api/mcp, so a person can use their Flexmywork from Claude.
// This file is the protocol only: who is asking, one JSON-RPC message in, one answer out. Streamable HTTP,
// stateless, JSON answers. There is no side door: every tool runs as the signed-in person, in their own
// private space, through the same functions, limits and key check as the app.
//
//   oauth.mjs, bearer.mjs   where to sign in, and whose token is good       mcp/tools.mjs     the list of tools
//   mcp/gate.mjs            what a tool may read, and what may leave         mcp/words.mjs     instructions and prompts
//   mcp/settings.mjs        what the person allows, and the preview          redact.mjs        stand-in names
//
// Two generations of the protocol are answered: 2026-07-28, where every request says who it is from and
// there is no handshake, and the ones before it, which begin with `initialize`.
import { LIMITS } from "./limits.mjs";
import { Refused } from "./check.mjs";
import { SUB } from "./scope.mjs";
import { checkBearer } from "./bearer.mjs";
import { resourceMetadata, challenge, RESOURCE } from "./oauth.mjs";
import { active, called } from "./usage.mjs";
import { readNames, used } from "./mcp/settings.mjs";
import { TOOLS, isOn, listed } from "./mcp/tools.mjs";
import { PROMPTS, INSTRUCTIONS } from "./mcp/words.mjs";
import { run, leaving } from "./mcp/gate.mjs";

export { RESOURCE };
const NOW = "2026-07-28", BEFORE = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];   // newest first
const SERVER = { name: "flexmywork", title: "Flexmywork", version: "1.0.0", websiteUrl: "https://flexmywork.com" };
const CAN = { tools: {}, prompts: {} };
const BODY = 4 * LIMITS.bodyBytes;   // a saved job carries a page of text

const headers = { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" };
const reply = (statusCode, obj, more) => ({ statusCode, headers: { ...headers, ...more }, body: obj === undefined ? "" : JSON.stringify(obj) });
export const metadata = () => reply(200, resourceMetadata(), { "cache-control": "public, max-age=3600" });

const rpcError = (status, id, code, message, data) => reply(status, { jsonrpc: "2.0", id: id ?? null, error: { code, message, ...(data ? { data } : {}) } });
const META = "io.modelcontextprotocol/";
const plainHeader = (v) => { const m = typeof v === "string" && v.match(/^=\?base64\?(.*)\?=$/); return m ? Buffer.from(m[1], "base64").toString("utf8") : v; };

/** What is wrong with a 2026-07-28 request, or null. Its headers must say the same as its body. */
function wrong(msg, head) {
  const { id, method, params } = msg, meta = params?._meta || {}, version = meta[`${META}protocolVersion`], bad = (what) => rpcError(400, id, -32020, `Header mismatch: ${what}`);
  if (typeof version !== "string") return rpcError(400, id, -32602, `Missing _meta ${META}protocolVersion`);
  if (head["mcp-protocol-version"] !== version) return bad("MCP-Protocol-Version");
  if (version !== NOW) return rpcError(400, id, -32022, "Unsupported protocol version", { supported: [NOW, ...BEFORE], requested: version });
  if (!meta[`${META}clientCapabilities`] || typeof meta[`${META}clientCapabilities`] !== "object") return rpcError(400, id, -32602, `Missing _meta ${META}clientCapabilities`);
  if (head["mcp-method"] !== method) return bad("Mcp-Method");
  if ((method === "tools/call" || method === "prompts/get") && plainHeader(head["mcp-name"]) !== params?.name) return bad("Mcp-Name");
  return null;
}

/** One request to /api/mcp. `jwks` and `tableFor` are passed on from makeHandler. */
export async function mcp(event, { jwks, tableFor, deps }) {
  const method = event?.requestContext?.http?.method || "GET", head = event?.headers || {};
  if (method !== "POST") return reply(405, { ok: false, error: "Method not allowed" }, { allow: "POST" });   // no event stream: this server only answers

  const bearer = String(head.authorization || "").match(/^Bearer\s+(\S+)$/i)?.[1];
  const who = await checkBearer(bearer, { client: process.env.CONNECTOR_CLIENT, jwks });
  if (!who || !SUB.test(who.sub)) return reply(401, { ok: false, error: "Sign in to Flexmywork to use the connector." }, { "www-authenticate": challenge(!!bearer) });
  const sub = who.sub;

  let msg;
  try {
    const raw = event.isBase64Encoded ? Buffer.from(event.body || "", "base64").toString("utf8") : (event.body || "");
    if (raw.length > BODY) throw new Error("too large");
    msg = JSON.parse(raw);
  } catch { return rpcError(400, null, -32700, "Parse error"); }
  if (!msg || typeof msg !== "object" || Array.isArray(msg) || msg.jsonrpc !== "2.0") return rpcError(400, null, -32600, "One JSON-RPC 2.0 message at a time.");
  if (typeof msg.method !== "string" || msg.id === undefined || msg.id === null) return reply(202);   // a notification or a reply: nothing to answer
  const { id } = msg, params = msg.params && typeof msg.params === "object" && !Array.isArray(msg.params) ? msg.params : {};

  const modern = params._meta?.[`${META}protocolVersion`] !== undefined || head["mcp-protocol-version"] === NOW;
  if (modern) { const no = wrong(msg, head); if (no) return no; }
  const about = modern ? { resultType: "complete", _meta: { [`${META}serverInfo`]: SERVER } } : {};
  const brief = modern ? { ttlMs: 60000, cacheScope: "private" } : {};   // a part can be switched off at any time, so lists are not kept long
  const rpc = (result) => reply(200, { jsonrpc: "2.0", id, result: { ...about, ...result } });

  if (modern && msg.method === "server/discover") return rpc({ supportedVersions: [NOW, ...BEFORE], capabilities: CAN, instructions: INSTRUCTIONS, ...brief });
  if (!modern && msg.method === "initialize") return rpc({ protocolVersion: BEFORE.includes(params.protocolVersion) ? params.protocolVersion : BEFORE[0], capabilities: CAN, serverInfo: SERVER, instructions: INSTRUCTIONS });
  if (!modern && msg.method === "ping") return rpc({});
  if (!["tools/list", "tools/call", "prompts/list", "prompts/get"].includes(msg.method)) return rpcError(200, id, -32601, "Method not found");   // 200: a 404 would be replaced by a page (CloudFront)

  const wanted = msg.method === "tools/call" ? TOOLS.find((t) => t.name === params.name) : msg.method === "prompts/get" ? PROMPTS.find((p) => p.name === params.name) : null;
  if (msg.method === "tools/call" && !wanted) return rpcError(200, id, -32602, "Unknown tool");
  if (msg.method === "prompts/get" && !wanted) return rpcError(200, id, -32602, "Unknown prompt");
  const said = (text, isError) => rpc({ content: [{ type: "text", text }], isError });
  try {
    const db = await tableFor(sub), base = { db, sub, deps };
    await active(db, sub);
    const allowed = await readNames(base), { settings, names } = allowed;
    if (msg.method === "tools/list") return rpc({ tools: TOOLS.filter((t) => isOn(t, settings)).map(listed), ...brief });
    if (msg.method === "prompts/list") return rpc({ prompts: PROMPTS.filter((p) => p.needs(settings)).map(({ name, title, description, arguments: a }) => ({ name, title, description, ...(a.length ? { arguments: a } : {}) })), ...brief });
    const args = params.arguments && typeof params.arguments === "object" && !Array.isArray(params.arguments) ? params.arguments : {};
    if (msg.method === "prompts/get") {
      if (!wanted.needs(settings)) return rpcError(200, id, -32602, "This prompt is switched off in Flexmywork, under Connect Claude.");
      return rpc({ description: wanted.description, messages: [{ role: "user", content: { type: "text", text: leaving(wanted.say(args), names) } }] });
    }
    if (!isOn(wanted, settings)) return said("The person has switched this off in Flexmywork, under Connect Claude.", true);
    await used(base, allowed.row);
    const out = await run(base, wanted, args, allowed);
    if (!out.isError) called(`mcp ${wanted.name}`);
    return said(out.text, out.isError);
  } catch (err) {
    if (!(err instanceof Refused)) console.error("mcp error", wanted?.name || msg.method, err?.name || "error");
    const line = err instanceof Refused ? err.message : "That did not work. Try again.";
    return msg.method === "tools/call" ? said(line, true) : rpcError(200, id, err instanceof Refused ? -32602 : -32603, line);
  }
}
