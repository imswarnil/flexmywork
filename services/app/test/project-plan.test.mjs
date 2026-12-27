// The plan of a project: its cards, their pictures, what goes on the case study, and that all of it stays the person's own.
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { makeHandler } from "../src/handler.mjs";
import { LIMITS } from "../src/limits.mjs";
import { narrowed } from "../src/mcp/gate.mjs";
import { all } from "../src/store.mjs";
import { rows, fakeTable, fakePublic, fakeFiles, upload, jwks, caller, token } from "./fake.mjs";

console.log = () => {};
const call = caller(makeHandler({ jwks, embed: async () => null, tableFor: async (sub) => fakeTable(sub), publicTable: fakePublic, filesFor: async (sub) => fakeFiles(sub) }));
const post = (route, body, who) => call("POST", `/api/${route}`, body, who);
const cards = async (projectId) => (await call("GET", "/api/tasks", null, undefined, { projectId })).tasks;
async function picture() {
  const s = await post("file-start", { kind: "project-image", name: "a.png", type: "image/png", size: 10 });
  upload(s.upload.url, 10);
  return (await post("file-done", { id: s.file.id })).file.id;
}
const has = (id) => [...rows.keys()].some((k) => k.includes(`FILE#${id}`));
beforeEach(() => rows.clear());

test("cards are made, moved, put in order and removed", async () => {
  const p = (await post("project", { name: "Cam" })).project, a = (await post("task", { projectId: p.id, title: " Draw  it " })).task;
  const b = (await post("task", { projectId: p.id, title: "Build it", column: "planned", size: "small", due: "2027-02-01", note: "a\n\n\n\nb", problem: "Nobody  can find it" })).task;
  assert.deepEqual([a.title, a.column, a.doneAt, a.problem, b.size, b.due, b.note, b.problem], ["Draw it", "idea", "", "", "small", "2027-02-01", "a\n\nb", "Nobody can find it"]);
  const c = (await post("task", { projectId: p.id, title: "Ship it", column: "planned" })).task;
  assert.ok(c.order > b.order, "a new card goes last");
  await post("task", { projectId: p.id, id: c.id, order: b.order - 1 });
  assert.deepEqual((await cards(p.id)).map((t) => t.title), ["Draw it", "Ship it", "Build it"]);
  assert.ok((await post("task", { projectId: p.id, id: b.id, column: "done" })).task.doneAt);
  assert.equal((await post("task", { projectId: p.id, id: b.id, column: "building" })).task.doneAt, "");
  await post("task-remove", { projectId: p.id, id: a.id });
  assert.equal((await post("task-remove", { projectId: p.id, id: a.id })).status, 200, "twice is fine");
  assert.equal((await cards(p.id)).length, 2);
});

test("what a card may hold", async () => {
  const p = (await post("project", { name: "Cam" })).project, say = async (body) => (await post("task", { projectId: p.id, title: "x", ...body })).status;
  for (const bad of [{ title: " " }, { title: "x".repeat(LIMITS.taskTitle + 1) }, { column: "later" }, { size: "huge" }, { due: "soon" }, { pictures: [{ fileId: "20260101T000000000Z-000000000000" }] }, { pictures: "x" }, { entryIds: ["20260101T000000000Z-000000000000"] },
    { note: "AKIA" + "ABCDEFGHIJKLMNOP" }]) assert.equal(await say(bad), 422, JSON.stringify(bad));
  assert.equal(await say({ order: "1" }), 400);
  assert.equal(await say({ projectId: "20260101T000000000Z-000000000000" }), 400);
  assert.equal(await say({ projectId: "../x" }), 400);
  assert.equal((await call("GET", "/api/tasks", null, undefined, {})).status, 400);
  for (let i = 0; i < LIMITS.projectTasks; i++) await post("task", { projectId: p.id, title: `c${i}` });
  assert.equal(await say({}), 422, "a plan is full at its limit");
});

test("a card's picture is their own file, is read by an address, and goes with its last card", async () => {
  const p = (await post("project", { name: "Cam" })).project, one = await picture(), both = await picture();
  const t = (await post("task", { projectId: p.id, title: "x", pictures: [{ fileId: one, caption: "First" }, { fileId: both }] })).task;
  assert.ok(t.pictures[0].url.includes(one)); assert.equal(t.pictures[0].caption, "First");
  await post("project", { id: p.id, images: [{ fileId: both }] });
  await post("task-remove", { projectId: p.id, id: t.id });
  assert.deepEqual([has(one), has(both)], [false, true], "the project still shows the other");
  const again = await picture(), u = (await post("task", { projectId: p.id, title: "y", pictures: [{ fileId: again }] })).task;
  await post("file-remove", { id: again });
  assert.deepEqual((await cards(p.id)).find((x) => x.id === u.id).pictures, []);
});

test("a feature can carry one of the project's pictures; plain lines keep working and keep the picture", async () => {
  const a = await picture(), b = await picture(), p = (await post("project", { name: "Cam", features: ["Alerts"], images: [{ fileId: a }] })).project;
  assert.deepEqual([p.features, p.featureList], [["Alerts"], [{ text: "Alerts", fileId: "", taskId: "" }]]);
  assert.equal((await post("project", { id: p.id, features: [{ text: "Alerts", fileId: b }] })).status, 422, "not one of its pictures");
  const t = (await post("task", { projectId: p.id, title: "Alerts", column: "done" })).task;
  const with1 = (await post("project", { id: p.id, features: [{ text: "Alerts", fileId: a, taskId: t.id }, "Checks"] })).project;
  assert.deepEqual([with1.features, with1.featureList[0]], [["Alerts", "Checks"], { text: "Alerts", fileId: a, taskId: t.id }]);
  assert.equal((await post("project", { id: p.id, features: ["alerts", "New"] })).project.featureList[0].fileId, a, "from a tool that knows only lines");
  assert.equal((await post("project", { id: p.id, images: [] })).project.featureList[0].fileId, "", "gone with the picture");
  assert.equal((await post("project", { id: p.id, features: [{}] })).status, 422);
});

test("the plan is private: no other person, no connector, no public page; it is in the export and goes with the project", async () => {
  const p = (await post("project", { name: "Cam", features: ["Alerts"] })).project;
  await post("task", { projectId: p.id, title: "A quiet plan" });
  const other = await token({ sub: "99999999-9999-4999-8999-999999999999" });
  assert.equal((await call("GET", "/api/tasks", null, other, { projectId: p.id })).status, 400);
  const sub = [...rows.keys()].find((k) => k.includes("TASK#")).match(/USER#([0-9a-z-]+)/)[1];
  const areas = { log: true, projects: true, learning: true, jobs: true, resumes: true };
  assert.equal((await all(fakeTable(sub), sub, "TASK#")).length, 1);
  assert.deepEqual(await all(narrowed(fakeTable(sub), { areas, private: true }), sub, "TASK#"), []);
  await post("site", { handle: "ada-plan", sections: { cases: { show: true, story: true } } });
  await post("site-publish", { published: true });
  assert.ok(!(await call("GET", "/api/public", null, null, { handle: "ada-plan" })).text.includes("quiet plan"));
  assert.equal((await call("GET", "/api/export")).projectPlans[0].title, "A quiet plan");
  await post("project-remove", { id: p.id });
  assert.ok(![...rows.keys()].some((k) => k.includes("TASK#")));
});

test("an industry on a project and on the profile; five at most", async () => {
  assert.equal((await post("project", { name: "Cam", industry: " Retail " })).project.industry, "Retail");
  assert.deepEqual((await post("me", { industries: ["Healthcare", "healthcare", "Space"] })).profile?.industries ?? (await call("GET", "/api/me")).industries, ["Healthcare", "Space"]);
  assert.equal((await post("me", { industries: ["a", "b", "c", "d", "e", "f"] })).status, 422);
});
