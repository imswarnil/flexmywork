// A small DynamoDB for tests: tables in memory, and the update and condition expressions our code writes,
// read for real. Like AWS it refuses an expression that names something it was not given, a value or a
// name that is sent and not used, and one field changed twice in one update.
const KEYS = { "flexmywork-newsletter": ["email"], "flexmywork-contact": ["id"], "flexmywork-signals": ["pk", "sk"] };
const failed = () => Object.assign(new Error("condition"), { name: "ConditionalCheckFailedException" });
const invalid = (m) => Object.assign(new Error(m), { name: "ValidationException" });
const RESERVED = ["status", "token", "name", "source", "region", "segments", "from", "type", "date", "items", "count", "ttl"];

export function makeDb(tables = {}) {
  const table = (name) => { if (!KEYS[name]) throw invalid(`no table ${name}`); return (tables[name] ||= new Map()); };
  const id = (name, key) => KEYS[name].map((k) => key[k]).join("|");
  async function send(cmd) {
    const i = cmd.input, kind = cmd.constructor.name, rows = table(i.TableName);
    const usedN = new Set(), usedV = new Set();
    const N = (n) => {
      if (n.startsWith("#")) { if (!(n in (i.ExpressionAttributeNames || {}))) throw invalid(`unknown ${n}`); usedN.add(n); return i.ExpressionAttributeNames[n]; }
      if (RESERVED.includes(n.toLowerCase())) throw invalid(`reserved word ${n}`);
      return n;
    };
    const V = (v) => { if (!(v in (i.ExpressionAttributeValues || {}))) throw invalid(`unknown ${v}`); usedV.add(v); return i.ExpressionAttributeValues[v]; };
    const allUsed = () => {
      for (const n of Object.keys(i.ExpressionAttributeNames || {})) if (!usedN.has(n)) throw invalid(`unused ${n}`);
      for (const v of Object.keys(i.ExpressionAttributeValues || {})) if (!usedV.has(v)) throw invalid(`unused ${v}`);
    };
    const holds = (row = {}) => (i.ConditionExpression ? condition(i.ConditionExpression, row, N, V) : true);
    if (kind === "GetCommand") {
      const row = rows.get(id(i.TableName, i.Key));
      if (i.ProjectionExpression) { const f = i.ProjectionExpression.split(/,\s*/).map(N); allUsed(); return { Item: row && Object.fromEntries(f.filter((k) => k in row).map((k) => [k, row[k]])) }; }
      return { Item: row && { ...row } };
    }
    if (kind === "PutCommand") { const k = id(i.TableName, i.Item); const ok = holds(rows.get(k)); allUsed(); if (!ok) throw failed(); rows.set(k, Object.fromEntries(Object.entries(i.Item).filter(([, v]) => v !== undefined))); return {}; }
    if (kind === "DeleteCommand") { rows.delete(id(i.TableName, i.Key)); return {}; }
    if (kind === "UpdateCommand") {
      const k = id(i.TableName, i.Key), old = rows.get(k), row = { ...i.Key, ...old }, touched = new Set();
      const ok = holds(old);
      const parts = i.UpdateExpression.split(/\b(SET|REMOVE|ADD|DELETE) /).slice(1);
      const touch = (n) => { if (touched.has(n)) throw invalid(`two changes to ${n}`); if (n in i.Key) throw invalid("part of the key"); touched.add(n); return n; };
      const read = (e) => { const m = e.match(/^if_not_exists\((\S+), (\S+)\)$/); return m ? (N(m[1]) in (old || {}) ? old[N(m[1])] : (V(m[2]), V(m[2]))) : V(e); };
      for (let p = 0; p < parts.length; p += 2) for (const one of parts[p + 1].trim().split(/, (?![^(]*\))/)) {
        if (parts[p] === "SET") { const [l, r] = one.split(" = "); if (/if_not_exists/.test(r)) V(r.match(/(:\w+)\)$/)[1]); row[touch(N(l))] = read(r); }
        if (parts[p] === "REMOVE") delete row[touch(N(one))];
        const [l, r] = one.split(" ");
        if (parts[p] === "ADD") { const n = touch(N(l)), v = V(r); row[n] = v instanceof Set ? new Set([...(row[n] || []), ...v]) : (row[n] || 0) + v; }
        if (parts[p] === "DELETE") { const n = touch(N(l)), left = new Set([...(row[n] || [])].filter((x) => !V(r).has(x))); V(r); left.size ? (row[n] = left) : delete row[n]; }
      }
      allUsed();
      if (!ok) throw failed();
      rows.set(k, row);
      return i.ReturnValues === "UPDATED_NEW" ? { Attributes: Object.fromEntries([...touched].map((n) => [n, row[n]])) } : {};
    }
    if (kind === "QueryCommand") {
      if (i.IndexName) return { Items: [...rows.values()].filter((r) => (i.IndexName === "wall-index" ? r.wall : r.game)).map((r) => ({ ...r })) };
      if (i.KeyConditionExpression !== "pk = :pk") throw invalid("unexpected query");
      const all = [...rows.values()].filter((r) => r.pk === V(":pk")).sort((a, b) => (a.sk < b.sk ? -1 : 1));
      return { Items: (i.ScanIndexForward === false ? all.reverse() : all).slice(0, i.Limit).map((r) => ({ ...r })) };
    }
    throw invalid("unexpected " + kind);
  }
  return { send, tables, table };
}

/** AND, OR, NOT, brackets, the comparisons, attribute_exists, attribute_not_exists, contains and size. */
function condition(text, row, N, V) {
  const t = text.match(/attribute_not_exists|attribute_exists|contains|size|AND|OR|NOT|<>|<=|>=|[()<>=,]|[#:]?\w+/g);
  let p = 0;
  const next = (want) => { const x = t[p++]; if (want && x !== want) throw invalid(`expected ${want} in ${text}`); return x; };
  const operand = () => {
    if (t[p] === "size") { next(); next("("); const v = row[N(next())]; next(")"); return v === undefined ? undefined : v.size ?? v.length; }
    const x = next();
    return x.startsWith(":") ? V(x) : row[N(x)];
  };
  const one = () => {
    if (t[p] === "NOT") { next(); return !one(); }
    if (t[p] === "(") { next(); const v = or(); next(")"); return v; }
    if (/^attribute_/.test(t[p])) { const f = next(); next("("); const has = row[N(next())] !== undefined; next(")"); return f === "attribute_exists" ? has : !has; }
    if (t[p] === "contains") { next(); next("("); const s = operand(); next(","); const v = operand(); next(")"); return s === undefined ? false : s instanceof Set ? s.has(v) : s.includes(v); }
    const a = operand(), op = next(), b = operand();
    if (op === "<>") return a !== b;
    return a !== undefined && b !== undefined && (op === "=" ? a === b : op === "<" ? a < b : op === ">" ? a > b : op === "<=" ? a <= b : a >= b);
  };
  const and = () => { let v = one(); while (t[p] === "AND") { next(); const w = one(); v = v && w; } return v; };
  const or = () => { let v = and(); while (t[p] === "OR") { next(); const w = and(); v = v || w; } return v; };
  const v = or();
  if (p !== t.length) throw invalid(`left over in ${text}`);
  return v;
}
