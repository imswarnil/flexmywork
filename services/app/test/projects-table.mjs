// The table flexmywork-projects in memory, for the tests of the app API, billing and the admin API. Who may do
// what is read from the real policy files in infra/, so a call that AWS would refuse is refused here, and the
// expressions are really worked out. `projects` is shared: what one function writes, the next one reads.
import { readFileSync } from "node:fs";

export const PROJECTS = "flexmywork-projects";
export const projects = new Map();   // "pk|sk" -> row
const named = (name) => (m) => Object.assign(new Error(m), { name });
const denied = named("AccessDeniedException"), failed = named("ConditionalCheckFailedException"), invalid = named("ValidationException");
const statements = (file) => JSON.parse(readFileSync(new URL(`../../../infra/${file}`, import.meta.url), "utf8")).Statement.filter((s) => [s.Resource].flat().some((r) => r.endsWith(`table/${PROJECTS}`)));
const fits = (pattern, v) => new RegExp(`^${pattern.split("*").map((p) => p.replace(/[.+?^${}()|[\]\\#]/g, "\\$&")).join(".*")}$`).test(v);

/** `may("app-api-role-policy.json")` answers a `send` that keeps to that policy. */
export function projectsAs(file) {
  const rules = statements(file);
  return async (cmd) => {
    const i = cmd.input, action = cmd.constructor.name.replace("Command", ""), pk = i.Key?.pk ?? i.Item?.pk ?? i.ExpressionAttributeValues?.[":pk"];
    if (typeof pk !== "string" || !pk) throw invalid("no partition");
    const word = `dynamodb:${action === "Query" ? "Query" : `${action}Item`}`;
    const ok = rules.some((s) => [s.Action].flat().includes(word) && (!s.Condition || [s.Condition["ForAllValues:StringLike"]["dynamodb:LeadingKeys"]].flat().some((p) => fits(p, pk))));
    if (!ok) throw denied(`${word} ${pk.split("#")[0]}`);
    return run(i, action, pk);
  };
}
function run(i, action, pk) {
  const names = i.ExpressionAttributeNames || {}, values = i.ExpressionAttributeValues || {}, used = new Set();
  const N = (n) => { if (!n.startsWith("#")) return n; used.add(n); if (!(n in names)) throw invalid(n); return names[n]; };
  const V = (v) => { used.add(v); if (!(v in values) || values[v] === undefined) throw invalid(v); return values[v]; };
  const holds = (row) => {
    if (!i.ConditionExpression) return true;
    const one = (t) => {
      let m;
      const field = (n) => { const name = N(n); return row?.[name]; };   // the name counts as used, row or no row
      if ((m = t.match(/^attribute_(not_)?exists\(([#\w]+)\)$/))) return (field(m[2]) === undefined) === !!m[1];
      if ((m = t.match(/^size\(([#\w]+)\) < (:\w+)$/))) { const n = field(m[1])?.size ?? Infinity; return n < V(m[2]); }
      if ((m = t.match(/^([#\w]+) (=|<|<>) (:\w+)$/))) { const a = field(m[1]), b = V(m[3]); return m[2] === "=" ? a === b : m[2] === "<>" ? a !== b : a !== undefined && a < b; }
      throw invalid(`condition ${t}`);
    };
    return i.ConditionExpression.split(" OR ").map((side) => side.split(" AND ").map(one).every(Boolean)).some(Boolean);
  };
  const done = () => { for (const k of [...Object.keys(names), ...Object.keys(values)]) if (!used.has(k)) throw invalid(`not used ${k}`); };
  const at = (k) => `${k.pk}|${k.sk}`, clean = (r) => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined));
  if (action === "Query") {
    if (i.KeyConditionExpression !== "pk = :pk") throw invalid("key");
    const list = [...projects.values()].filter((r) => r.pk === pk && (!i.ExclusiveStartKey || r.sk < i.ExclusiveStartKey.sk)).sort((a, b) => (a.sk < b.sk ? 1 : -1)), page = list.slice(0, 40);
    return { Items: structuredClone(page), LastEvaluatedKey: list.length > 40 ? { pk, sk: page.at(-1).sk } : undefined };
  }
  const key = at(i.Item || i.Key), old = projects.get(key);
  if (action === "Get") return { Item: old && structuredClone(old) };
  const fine = holds(old);
  if (action === "Put") { done(); if (!fine) throw failed("put"); projects.set(key, structuredClone(clean(i.Item))); return {}; }
  if (action === "Delete") { done(); if (!fine) throw failed("delete"); projects.delete(key); return {}; }
  const row = { ...i.Key, ...structuredClone(old) }, before = {};
  for (const [, verb, rest] of i.UpdateExpression.matchAll(/(SET|REMOVE|ADD) (.*?)(?= (?:SET|REMOVE|ADD) |$)/g)) for (const part of rest.split(/, (?![^(]*\))/)) {
    if (verb === "REMOVE") { delete row[N(part)]; continue; }
    const [left, right] = verb === "SET" ? part.split(" = ") : part.split(" "), n = N(left);
    if (old?.[n] !== undefined) before[n] = structuredClone(old[n]);
    if (verb === "ADD") { const v = V(right); if (v instanceof Set && !v.size) throw invalid("empty set"); row[n] = v instanceof Set ? new Set([...(row[n] || []), ...v]) : (row[n] || 0) + v; continue; }
    const keep = right.match(/^if_not_exists\((\S+), (\S+)\)$/);
    if (keep) { const v = V(keep[2]); row[n] = row[N(keep[1])] ?? v; } else row[n] = V(right);
  }
  done();
  if (!fine) throw failed("update");
  projects.set(key, clean(row));
  return { Attributes: structuredClone(i.ReturnValues === "UPDATED_OLD" ? before : i.ReturnValues === "ALL_NEW" ? row : {}) };
}
