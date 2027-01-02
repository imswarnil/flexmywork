// The one way in and out for every tool of the connector. A tool never sees the person's table as it is,
// and never answers Claude itself:
//
//   the table  `ctx.db` reads through a filter: rows of a part that is switched off are not there, and
//              neither are private entries (unless the person shares them). So no tool can forget to
//              leave them out. Writing goes through `ctx.full`, which is the app's own way in.
//   arguments  exact stand-ins Claude uses are turned back into the real names before a tool runs.
//   answers    every text a tool answers with, and every refusal, has its names replaced here, last of all.
import { QueryCommand } from "@aws-sdk/lib-dynamodb";
import { Refused } from "../check.mjs";
import { ID, all } from "../store.mjs";
import { walk, holdsMark } from "../redact.mjs";
import * as site from "../site.mjs";
import { readNames } from "./settings.mjs";

/**
 * Which rows belong to which part. A row not named here can not be read by a tool at all: files,
 * documents, the imported resume, support, the website, talks with recruiters, and whatever is added later.
 */
const PART = { "ENTRY#": "log", "COMPANY#": "projects", "PROJECT#": "projects", "SKILL#": "learning", "GOAL#": "learning", PLAN: "learning",
  "JOB#": "jobs", "WATCH#": "jobs", "ALERT#": "jobs", "PREP#": "jobs", "RDOC#": "resumes", "RBODY#": "resumes" };
const partOf = (sk) => Object.entries(PART).find(([p]) => sk === p || (p.endsWith("#") && sk.startsWith(p)))?.[1];
const OPEN = (sk) => sk === "PROFILE" || sk.startsWith("COUNT#");

/** The person's table as Claude may read it. */
export function narrowed(db, settings) {
  const may = (sk) => typeof sk === "string" && (OPEN(sk) || settings.areas[partOf(sk)] === true);
  const shown = (row) => !!row && may(row.sk) && (!row.sk.startsWith("ENTRY#") || row.private !== true || settings.private === true);
  return {
    async send(cmd) {
      const name = cmd.constructor.name, i = cmd.input;
      if (name === "GetCommand") {
        if (!may(i.Key.sk)) return {};
        const out = await db.send(cmd);
        return shown(out.Item) ? out : {};
      }
      if (name === "QueryCommand") {
        const prefix = i.ExpressionAttributeValues[":e"];
        if (!may(prefix)) return i.Select === "COUNT" ? { Count: 0 } : { Items: [] };
        if (i.Select === "COUNT") throw new Error("count through the filter");
        // a page keeps its size: what was left out is made up for from further on
        const Items = [];
        let start = i.ExclusiveStartKey, last;
        do {
          const out = await db.send(new QueryCommand({ ...i, ExclusiveStartKey: start, Limit: i.Limit === undefined ? undefined : i.Limit - Items.length }));
          Items.push(...(out.Items || []).filter(shown));
          start = last = out.LastEvaluatedKey;
        } while (start && i.Limit !== undefined && Items.length < i.Limit);
        return { Items, LastEvaluatedKey: last };
      }
      // counting today's searches is the one write a reading tool makes
      if (name === "UpdateCommand" && i.Key.sk.startsWith("COUNT#")) return db.send(cmd);
      throw Object.assign(new Error("read only"), { name: "ReadOnly" });
    },
  };
}

const contextOf = ({ db, sub, deps, source = "claude" }, settings) => {
  const base = { sub, deps, source, files: () => null };   // no file is ever opened from here
  return { ...base, db: narrowed(db, settings), settings, full: { ...base, db } };
};

const HIDDEN_PART = "That text has a hidden part in it, like [email hidden]. Saving it would replace the real words. Leave that field out, or change it in the app.";
/** Arguments with stand-ins turned back. */
const intoReal = (args, names, tool) => walk(args, (s) => {
  if (ID.test(s)) return s;
  if (tool.writes && holdsMark(s)) throw new Refused(HIDDEN_PART);
  return names.unmask(s);
});

/** Refuses a field the tool does not name, so nothing Claude asks for is dropped without a word. */
function known(tool, args) {
  const extra = Object.keys(args).filter((k) => !Object.hasOwn(tool.input, k));
  if (extra.length) throw new Refused(`This tool does not take: ${extra.map((k) => k.slice(0, 40)).slice(0, 5).join(", ")}.`);
}

/** Runs one tool as the person and answers what may leave, as data and as text. The only caller of `tool.run`; its own only caller is act.mjs. */
export async function run(base, tool, args, { settings, names }) {
  let value, isError = false, status;
  try {
    known(tool, args);
    const ctx = contextOf(base, settings), real = intoReal(args, names, tool);
    value = await tool.run(ctx, real);
    if (tool.writes) {
      const [route, input] = tool.route(real, value);
      if (route) await site.refresh({ ...ctx.full }, route, input);   // a published page follows what it was made from, as after a change in the app
      names = (await readNames(base)).names;   // a new project at a confidential company has a stand-in from its first answer on
    }
  } catch (err) {
    if (!(err instanceof Refused)) throw err;
    value = err.message; isError = true; status = err.status;
  }
  const text = leaving(value, names);
  return { text, data: typeof value === "string" ? text : JSON.parse(text), isError, status };
}
/** The last step, for tools and prompts alike: names replaced in every text, then written out. */
export function leaving(value, names) {
  const safe = walk(value, names.mask);
  return typeof safe === "string" ? safe : JSON.stringify(safe);
}
/** Ids of private entries that are not shared: a resume line taken from one is left out too. */
export async function heldBack(ctx) {
  if (ctx.settings.private) return new Set();
  return new Set((await all(ctx.full.db, ctx.sub, "ENTRY#")).filter((e) => e.private === true).map((e) => e.id));
}
