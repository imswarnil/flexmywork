// Ideas for a project: fixed rules, a reason of the person's own for each, and what starting or hiding one does.
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { makeHandler } from "../src/handler.mjs";
import { INDUSTRIES, industryOf } from "../src/industries.mjs";
import { TEMPLATES, firstCards, suggest } from "../src/project-ideas.mjs";
import { projectFields, taskFields } from "../src/check.mjs";
import { rows, fakeTable, fakePublic, jwks, caller } from "./fake.mjs";

console.log = () => {};
const call = caller(makeHandler({ jwks, embed: async () => null, tableFor: async (sub) => fakeTable(sub), publicTable: fakePublic }));
const post = (route, body) => call("POST", `/api/${route}`, body), read = () => call("GET", "/api/project-ideas");
beforeEach(() => rows.clear());

test("the list is sound: ids once, industries from the one list, and all of it can be saved as it is", () => {
  assert.equal(new Set(TEMPLATES.map((t) => t.id)).size, TEMPLATES.length);
  for (const t of TEMPLATES) {
    for (const i of t.industries) assert.ok(INDUSTRIES.includes(i), i);
    projectFields({ name: t.name, summary: t.about, kind: t.kind }, { create: true });
    firstCards(t).forEach((c) => taskFields(c, { create: true }));
    assert.ok(t.cards.length >= 4 && t.skills.length);
  }
  for (const i of INDUSTRIES.filter((x) => x !== "Other")) assert.ok(suggest({ industries: [{ name: i, from: "" }] }).length, `an idea for ${i}`);
});
test("industries written before count as the same, and others are kept", () => {
  assert.deepEqual(["Health", "consumer and goods", "Consumer & Goods", "Finance", "IT Services", " Space ", ""].map(industryOf), ["Healthcare", "Consumer goods", "Consumer goods", "Banking and finance", "Software", "Space", ""]);
});
test("nothing known gives no ideas, and every idea has a reason that names something given", () => {
  assert.deepEqual(suggest({}), []);
  const given = { shown: [{ name: "Postgres", count: 3 }], missing: [{ name: "Kubernetes", from: ["Backend Engineer, Acme"] }], learning: ["Go"], industries: [{ name: "Health", from: "Fern" }], role: "Data analyst", max: 99 };
  const out = suggest(given), names = /Postgres in 3 entries|Kubernetes|Go\.|Healthcare from Fern|Data analyst/;
  for (const i of out) { assert.ok(i.why.length && i.why.length <= 3); for (const w of i.why) assert.match(w.text, names); }
  assert.ok(out.some((i) => i.id === "cluster-lab" && i.learn.includes("Kubernetes") && !i.uses.includes("Kubernetes")));
  assert.deepEqual(out, suggest(given), "the same every time");
});
test("aimed at one company or another role, only ideas with a reason from there are shown, and one of them can be started", async () => {
  await post("me", { targetRole: "Backend Engineer" });
  await post("skill", { name: "SQL" });
  const watch = (await post("watch", { company: "Kestrel", board: { kind: "greenhouse", token: "kestrel" }, titles: ["Platform Engineer"] })).watch;
  const row = [...rows.values()].find((r) => r.id === watch.id);
  row.findings = [{ title: "Platform Engineer", url: "https://x.example/1", match: true, have: [], missing: ["Kubernetes"] }, { title: "Chef", url: "https://x.example/2", match: false, missing: ["Statistics"] }];
  const look = (query) => call("GET", "/api/project-ideas", null, undefined, query), ids = (r) => r.ideas.map((i) => i.id);
  const there = await look({ watch: watch.id });
  assert.equal(there.ideas[0].id, "cluster-lab"); assert.match(there.ideas[0].why[0].text, /Kestrel asks for Kubernetes/);
  assert.ok(there.ideas.every((i) => i.why.some((w) => w.kind === "job" || w.kind === "role")));
  const role = await look({ role: "Product  designer" });
  assert.ok(ids(role).includes("usability-round") && !ids(role).includes("ledger"), ids(role).join());
  assert.match(role.ideas.find((i) => i.id === "usability-round").why.map((w) => w.text).join(), /Product designer/);
  assert.equal((await look({ watch: "nobody" })).status, 400);
  const made = await post("project-idea-start", { id: "usability-round", role: "Product designer" });
  assert.deepEqual([made.status, made.project.status], [200, "idea"]);
});
test("read, hide, start: a project with its first cards, and no skill the person does not have", async () => {
  assert.deepEqual((await read()).ideas, []);
  await post("skill", { name: "Docker" });
  await post("entry", { text: "Put the app in Docker", kind: "shipped", skills: ["Docker"] });
  await post("job", { title: "Platform Engineer", company: "Acme", requirements: ["Kubernetes"] });
  const lab = (await read()).ideas.find((i) => i.id === "cluster-lab");
  assert.match(lab.why[0].text, /^Platform Engineer, Acme asks for Kubernetes/);
  await post("project-idea-hide", { id: "cluster-lab" });
  const after = await read();
  assert.ok(!after.ideas.some((i) => i.id === "cluster-lab")); assert.equal(after.hidden, 1);
  await post("project-idea-hide", { all: true });
  const made = await post("project-idea-start", { id: "cluster-lab" });
  assert.deepEqual([made.project.status, made.project.tech, made.project.problem, made.tasks.length, made.tasks[0].column], ["idea", ["Docker"], "", 6, "planned"]);
  assert.deepEqual((await call("GET", "/api/skills")).skills.map((s) => s.name), ["Docker"]);
  assert.equal((await call("GET", "/api/tasks", null, undefined, { projectId: made.project.id })).tasks.length, 6);
  assert.ok(!(await read()).ideas.some((i) => i.id === "cluster-lab"), "started once");
  assert.equal((await post("project-idea-start", { id: "cluster-lab" })).status, 400);
  assert.equal((await post("project-idea-hide", { id: "<x>" })).status, 400);
  assert.deepEqual((await call("GET", "/api/export")).projectIdeas, { hidden: [], started: ["cluster-lab"] });
});
