// Projects told as case studies, the marks of companies and projects, and changing an entry in place.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

registerHooks({
  resolve(name, context, next) {
    if (name === "@/lib/api") return { url: "data:text/javascript,export const api = {}; export const messageOf = String;", shortCircuit: true };
    if (name.startsWith("@/")) return next(new URL(`../src/${name.slice(2)}.ts`, import.meta.url).href, context);
    return next(name.startsWith("./") && !/\.\w+$/.test(name) ? `${name}.ts` : name, context);
  },
});
const P = await import("../src/data/project.ts");
const I = await import("../src/data/project-icons.ts");
const { makeQueue } = await import("../src/data/optimistic.ts");
const { applied } = await import("../src/data/repo.ts");
const { parse, retype } = await import("../src/components/log/words.ts");
const { placeOf, inCompany, inProject } = await import("../src/components/log/place.ts");

const now = new Date(2026, 11, 27);
const dates = (start, end, status = "") => ({ start, end, status });

test("how long a project took counts both months, and says nothing it does not know", () => {
  assert.equal(P.lasted(dates("2026-12", ""), now), "1 month");
  assert.equal(P.lasted(dates("2025-11", "", "building"), now), "1 year 2 months");
  assert.equal(P.lasted(dates("2024-01", "2024-12"), now), "1 year");
  assert.equal(P.lasted(dates("2024-01", "", "shipped"), now), "", "done, but nobody said when");
  assert.equal(P.lasted(dates("", "2024-12"), now), "");
  assert.equal(P.lasted(dates("2025-05", "2024-12"), now), "");
  assert.equal(P.when(dates("2024-03", "", "building")), "Mar 2024 to now");
  assert.equal(P.when(dates("2024-03", "", "shipped")), "Mar 2024");
});

test("a link is known by its address, not by a name that looks like it", () => {
  const kind = (url, label = "") => P.linkKind({ url, label }).name;
  assert.equal(kind("https://github.com/example/pagewatch"), "GitHub");
  assert.equal(kind("github.com/example/pagewatch"), "GitHub");
  assert.equal(kind("https://github.com.example.net/x"), "Link");
  assert.equal(kind("https://thing.vercel.app"), "Live demo");
  assert.equal(kind("https://example.com", "Live demo"), "Live demo");
  assert.equal(kind("https://docs.example.com/x"), "Docs");
  assert.equal(kind("https://example.com"), "Link");
});

test("a project saved before there were kinds still has one, and an icon that fits", () => {
  const p = (more) => ({ name: "Thing", summary: "", tech: [], icon: "", kind: "", companyId: undefined, ...more });
  assert.equal(P.kindOf(p({})), "side");
  assert.equal(P.kindOf(p({ companyId: "c1" })), "work");
  assert.equal(P.kindOf(p({ companyId: "c1", kind: "freelance" })), "freelance");
  assert.equal(I.iconOfProject(p({ name: "Postgres 16 migration" })), "database");
  assert.equal(I.iconOfProject(p({ tech: ["React Native"] })), "phone");
  assert.equal(I.iconOfProject(p({ tech: ["Go"] })), "code");
  assert.equal(I.iconOfProject(p({ companyId: "c1" })), "briefcase");
  assert.equal(I.iconOfProject(p({ icon: "rocket", name: "database" })), "rocket", "what the person chose wins");
  assert.equal(I.iconOfProject(p({ icon: "constructor" })), "coffee", "an unknown name is not an icon");
});

test("a company's icon is only ever a small picture kept as text", () => {
  assert.ok(I.safeIcon("data:image/png;base64,iVBORw0KGgo="));
  for (const bad of ["https://example.com/a.png", "data:image/svg+xml;base64,PHN2Zz4=", "data:text/html;base64,PGI+", 'data:image/png;base64,AA" onerror="x', "javascript:alert(1)", undefined]) assert.equal(I.safeIcon(bad), "");
  assert.equal(I.shadeOf("Mossgate Systems", 8), I.shadeOf(" mossgate systems ", 8), "the same colour every time");
});

test("changing words keeps lines and old #words, and takes only a new #tag out", () => {
  assert.deepEqual(retype("Fixed the build", "Fixed the build #ci", ["aws"]), { text: "Fixed the build", tags: ["aws", "ci"] });
  assert.deepEqual(retype("Talked in #general today", "Talked in #general today, twice", []), { text: "Talked in #general today, twice", tags: [] });
  assert.deepEqual(retype("Closed it", "Closed #42 and C# work", []), { text: "Closed #42 and C# work", tags: [] });
  assert.deepEqual(retype("One", "One\ntwo  words", []), { text: "One\ntwo words", tags: [] });
  assert.deepEqual(retype("One", "  ", []), { text: "", tags: [] });
  assert.deepEqual(parse("Shipped it #Launch"), { clean: "Shipped it", tags: ["launch"] });
});

test("an entry with a change put on it", () => {
  const e = { id: "e1", daysAgo: 3, time: "", text: "A", kind: "shipped", tags: [], companyId: "c1", link: "a.example", links: ["a.example", "b.example"] };
  assert.equal(applied(e, { projectId: "p1" }).companyId, undefined, "the project says which company");
  assert.deepEqual(applied(e, { text: "B" }).links, ["a.example", "b.example"], "every link stays");
  assert.equal(applied(e, { links: [] }).link, undefined);
  assert.equal(applied({ ...e, projectId: "p1" }, { projectId: "" }).projectId, undefined);
  const day = new Date(), pad = (n) => String(n).padStart(2, "0");
  assert.equal(applied(e, { date: `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}` }).daysAgo, 0);
});

test("where an entry belongs", () => {
  const companies = [{ id: "c1", name: "Mossgate" }], projects = [{ id: "p1", name: "Move", companyId: "c1" }];
  assert.equal(placeOf({ projectId: "p1" }, companies, projects).company.id, "c1");
  assert.equal(placeOf({ project: "Move" }, companies, projects).project.id, "p1");
  assert.equal(placeOf({ project: "Old words" }, companies, projects).typed, "Old words");
  assert.deepEqual(placeOf({ projectId: "gone", project: "Move" }, companies, projects), { project: undefined, company: undefined, typed: undefined });
  assert.deepEqual(Object.keys(inCompany("c1")).sort(), Object.keys(inProject(projects[0])).sort(), "so an undo puts all of them back");
});

test("two quick changes: both stay on screen, in order, and a refused one alone is taken off", async () => {
  const sent = [];
  let server = { id: "e1", text: "a", kind: "shipped" };
  const queue = makeQueue((t, c) => ({ ...t, ...c }), async (id, change) => {
    sent.push(change);
    await new Promise((r) => setTimeout(r, 5));
    if (change.text === "no") throw new Error("Refused");
    return (server = { ...server, ...change });
  });
  let shown = server;
  const show = (t) => { shown = t; };
  const first = queue(shown, { text: "no" }, show);
  const second = queue(shown, { kind: "learned" }, show);
  assert.deepEqual(shown, { id: "e1", text: "no", kind: "learned" }, "at once, both");
  assert.equal((await first).why.message, "Refused");
  assert.deepEqual(shown, { id: "e1", text: "a", kind: "learned" });
  assert.equal(await second, null);
  assert.deepEqual(shown, { id: "e1", text: "a", kind: "learned" });
  assert.equal(sent.length, 2);
});
