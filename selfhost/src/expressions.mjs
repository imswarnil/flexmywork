// The small part of DynamoDB's expression language that the app API uses, read properly and not guessed at.
// Anything it does not know is an error, never something to skip: a condition that is quietly ignored would
// let one save write over another.
import { isDeepStrictEqual } from "node:util";

export const invalid = (message) => Object.assign(new Error(message), { name: "ValidationException" });
const TOKEN = /\s*(?:(<>|<=|>=|[=<>(),])|([#:]?[A-Za-z_][A-Za-z0-9_]*)(?![.[]))/y;

/** Reads one expression after another with the names and values that came beside them. */
export function reader({ ExpressionAttributeNames: names = {}, ExpressionAttributeValues: values = {} }) {
  const used = new Set();
  const take = (from, key, what) => {
    if (!Object.hasOwn(from, key) || from[key] === undefined) throw invalid(`${what} ${key} was not given`);
    used.add(key);
    return from[key];
  };

  function open(text) {
    const list = [];
    TOKEN.lastIndex = 0;
    while (TOKEN.lastIndex < text.trimEnd().length) {
      const m = TOKEN.exec(text);
      if (!m) throw invalid(`cannot read this expression: ${text}`);
      list.push(m[1] || m[2]);
    }
    let at = 0;
    const p = {
      peek: () => list[at], more: () => at < list.length,
      is: (word) => list[at] === word || (/^[A-Z]+$/.test(word) && list[at]?.toUpperCase() === word),
      eat: (word) => p.is(word) && !!(at += 1),
      need: (word) => { if (!p.eat(word)) throw invalid(`expected ${word} in: ${text}`); },
      field() {
        const t = list[at++] ?? "";
        if (t.startsWith("#")) return take(names, t, "the name");
        if (!/^[A-Za-z_]/.test(t)) throw invalid(`expected a field in: ${text}`);
        return t;
      },
      value() {
        const t = list[at++] ?? "";
        if (!t.startsWith(":")) throw invalid(`expected a value in: ${text}`);
        return take(values, t, "the value");
      },
      done: () => { if (p.more()) throw invalid(`cannot read ${p.peek()} in: ${text}`); },
    };
    return p;
  }

  // AND binds tighter than OR, as in DynamoDB. Both sides are always read, so a broken half is always seen.
  function either(p) {
    const parts = [both(p)];
    while (p.eat("OR")) parts.push(both(p));
    return (row) => parts.some((f) => f(row));
  }
  function both(p) {
    const parts = [one(p)];
    while (p.eat("AND")) parts.push(one(p));
    return (row) => parts.every((f) => f(row));
  }
  function one(p) {
    if (p.eat("(")) { const inside = either(p); p.need(")"); return inside; }
    if (p.eat("attribute_exists")) { p.need("("); const f = p.field(); p.need(")"); return (row) => row?.[f] !== undefined; }
    if (p.eat("attribute_not_exists")) { p.need("("); const f = p.field(); p.need(")"); return (row) => row?.[f] === undefined; }
    const f = p.field(), sign = p.peek();
    if (!["=", "<>", "<", "<=", ">", ">="].includes(sign)) throw invalid(`cannot read ${sign ?? "the end"} after ${f}`);
    p.eat(sign);
    const v = p.value();
    return (row) => compare(row?.[f], sign, v);
  }

  return {
    /** A test of a row (undefined when there is none). */
    condition(text) {
      if (text === undefined) return () => true;
      const p = open(text), test = either(p);
      p.done();
      return test;
    },
    /** `pk = :v`, alone or with `begins_with(sk, :v)`: the only two ways the app asks. */
    key(text = "") {
      const p = open(text);
      if (p.field() !== "pk") throw invalid(`a query starts with the partition: ${text}`);
      p.need("=");
      const pk = p.value();
      let prefix = "";
      if (p.eat("AND")) {
        p.need("begins_with"); p.need("(");
        if (p.field() !== "sk") throw invalid(`cannot read this query: ${text}`);
        p.need(","); prefix = p.value(); p.need(")");
      }
      p.done();
      if (typeof pk !== "string" || typeof prefix !== "string") throw invalid("a key is text");
      return { pk, prefix };
    },
    /** The fields asked for, or the whole row when none are named. */
    only(text) {
      if (text === undefined) return (row) => row;
      const p = open(text), fields = [];
      do fields.push(p.field()); while (p.eat(","));
      p.done();
      return (row) => row && Object.fromEntries(fields.filter((f) => row[f] !== undefined).map((f) => [f, row[f]]));
    },
    /** What an update makes of a row. Every right-hand side sees the row as it was. */
    update(text = "") {
      const p = open(text), steps = [], touched = new Set();
      const touch = (f) => {
        if (f === "pk" || f === "sk" || touched.has(f)) throw invalid(`cannot change ${f} here`);
        touched.add(f);
        return f;
      };
      const each = (step) => { do steps.push(step()); while (p.eat(",")); };
      while (p.more()) {
        if (p.eat("SET")) each(() => {
          const f = touch(p.field());
          p.need("=");
          if (!p.eat("if_not_exists")) { const v = p.value(); return (_, now) => { now[f] = v; }; }
          p.need("("); const g = p.field(); p.need(","); const v = p.value(); p.need(")");
          return (was, now) => { now[f] = was[g] === undefined ? v : was[g]; };
        });
        else if (p.eat("REMOVE")) each(() => { const f = touch(p.field()); return (_, now) => { delete now[f]; }; });
        else if (p.eat("ADD")) each(() => {
          const f = touch(p.field()), v = p.value();
          if (typeof v !== "number") throw invalid("only numbers can be added");
          return (was, now) => {
            if (was[f] !== undefined && typeof was[f] !== "number") throw invalid(`${f} is not a number`);
            now[f] = (was[f] ?? 0) + v;
          };
        });
        else throw invalid(`cannot read ${p.peek()} in: ${text}`);
      }
      if (!steps.length) throw invalid("an update that changes nothing");
      return (was) => { const now = { ...was }; for (const step of steps) step(was, now); return now; };
    },
    /** As DynamoDB: a name or a value nobody used is a mistake in the call. */
    end() {
      for (const key of [...Object.keys(names), ...Object.keys(values)]) if (!used.has(key)) throw invalid(`${key} was given and never used`);
    },
  };
}

function compare(a, sign, b) {
  if (sign === "=") return a !== undefined && isDeepStrictEqual(a, b);
  if (sign === "<>") return !isDeepStrictEqual(a, b);
  if (typeof a !== typeof b || !["number", "string"].includes(typeof a)) return false;
  const d = typeof a === "number" ? a - b : Buffer.compare(Buffer.from(a), Buffer.from(b));
  return sign === "<" ? d < 0 : sign === "<=" ? d <= 0 : sign === ">" ? d > 0 : d >= 0;
}
