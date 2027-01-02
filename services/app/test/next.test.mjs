// Resume documents, richer projects, ask your log, and goals.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LIMITS } from "../src/limits.mjs";
import { makeHandler } from "../src/handler.mjs";
import { ask } from "../src/ask.mjs";
import { rows, fakeTable, fakeFiles, jwks, ADA, BOB, bob, AWS_KEY, rowsOf, caller, measured } from "./fake.mjs";

console.log = () => {};
const handler = makeHandler({ jwks, embed: async () => null, tableFor: async (sub) => fakeTable(sub), filesFor: async (sub) => fakeFiles(sub) });
const call = caller(handler);
const get = (path, query, t) => call("GET", path, null, t, query);
const DOC = { id: "local-1", name: "Engineer, one page", updatedAt: 1766650000000, header: { name: "Ada L.", title: "Engineer", contact: [{ id: "c1", text: "ada@example.com" }] },
  sections: [{ id: "s1", kind: "experience", title: "Experience", column: "main", text: "", bullets: [], items: [{ id: "i1", title: "Engineer", org: "Northwind", place: "", start: "2024-03", end: "",
    bullets: [{ id: "b1", text: "Shipped the “billing” export — 40% faster.", from: { id: "20261225T101500123Z-1a2b3c4d5e6f", date: "2026-12-25" } }] }] }],
  design: { theme: "classic", paper: "a4", accent: "#E4572E", fonts: "studio", size: 10.5, line: 1.35, margin: 16, gap: 12, dates: "short", bullets: "dot", icons: true, monogram: false } };

let resume;
test("a resume document is saved as it is given, listed without its body, and read back whole", async () => {
  assert.deepEqual([(await get("/api/resumes")).resumes, (await get("/api/resumes")).max], [[], LIMITS.resumeDocs]);
  const made = await call("POST", "/api/resume-doc", { doc: DOC, pk: `USER#${BOB}`, rev: 9, bytes: 1 });
  assert.equal(made.status, 200, made.error);
  resume = made.resume;
  assert.match(resume.id, /^\d{8}T\d{9}Z-[0-9a-f]{12}$/);
  assert.deepEqual([resume.name, resume.rev, resume.bytes, Object.keys(resume).sort()], ["Engineer, one page", 1, Buffer.byteLength(JSON.stringify(DOC)), ["bytes", "createdAt", "id", "name", "rev", "updatedAt"]]);
  const list = (await get("/api/resumes")).resumes;
  assert.deepEqual([list.length, list[0].id, "doc" in list[0]], [1, resume.id, false]);
  const read = await get("/api/resume-doc", { id: resume.id });
  assert.deepEqual(read.resume.doc, DOC, "word for word, number for number");
  assert.deepEqual([read.resume.rev, read.resume.name], [1, "Engineer, one page"]);
  assert.equal(rowsOf(BOB, "").length, 0);
  assert.equal((await call("POST", "/api/resume-doc", { doc: { sections: [] }, name: "  Short   one " })).resume.name, "Short one");
  assert.equal((await call("POST", "/api/resume-doc", { doc: { name: 7 } })).resume.name, "Resume");
});

test("the template of a resume is the editor's own word: one from before and one we have not met are both kept", async () => {
  const { resume: r } = await call("POST", "/api/resume-doc", { doc: { ...DOC, v: 2 } });
  let rev = r.rev;
  for (const theme of ["sidebar", "wove", "ledgerline", "offprint", "docket", "one-we-add-later"]) {
    const saved = await call("POST", "/api/resume-doc", { id: r.id, rev, doc: { ...DOC, v: 3, design: { ...DOC.design, theme } } });
    assert.equal(saved.status, 200, theme);
    rev = saved.resume.rev;
    assert.deepEqual((await get("/api/resume-doc", { id: r.id })).resume.doc.design, { ...DOC.design, theme });
  }
  assert.equal((await call("POST", "/api/resume-doc-remove", { id: r.id })).status, 200);
});

test("two tabs do not overwrite each other silently", async () => {
  const mine = { ...DOC, header: { ...DOC.header, title: "Staff Engineer" } }, theirs = { ...DOC, header: { ...DOC.header, title: "Principal" } };
  const a = await call("POST", "/api/resume-doc", { id: resume.id, rev: 1, doc: mine });
  assert.deepEqual([a.status, a.resume.rev], [200, 2]);
  const b = await call("POST", "/api/resume-doc", { id: resume.id, rev: 1, doc: theirs });   // the other tab still holds rev 1
  assert.deepEqual([b.status, b.ok, b.conflict, b.rev, b.error], [409, false, true, 2, "This resume was changed somewhere else. Load it again, or save yours over it."]);
  assert.equal((await get("/api/resume-doc", { id: resume.id })).resume.doc.header.title, "Staff Engineer", "nothing was written");
  const forced = await call("POST", "/api/resume-doc", { id: resume.id, rev: b.rev, doc: theirs });   // "save mine over it"
  assert.deepEqual([forced.status, forced.resume.rev], [200, 3]);
  const renamed = await call("POST", "/api/resume-doc", { id: resume.id, rev: 3, name: "For Northwind" });
  assert.deepEqual([renamed.resume.rev, renamed.resume.name], [4, "For Northwind"]);
  const read = (await get("/api/resume-doc", { id: resume.id })).resume;
  assert.deepEqual([read.rev, read.name, read.doc.header.title], [4, "For Northwind", "Principal"]);
  for (const bad of [{ id: resume.id, doc: mine }, { id: resume.id, rev: 0, doc: mine }, { id: resume.id, rev: "4", doc: mine }, { id: resume.id, rev: 4 }, { id: "x", rev: 1, doc: mine }]) assert.equal((await call("POST", "/api/resume-doc", bad)).status, 400);
  assert.equal((await call("POST", "/api/resume-doc", { id: "20200101T000000000Z-000000000000", rev: 1, doc: mine })).status, 400, "one that is not there");
});

test("a document must be an object of a sane size and depth, with no key in it", async () => {
  const deep = (n) => (n ? { a: deep(n - 1) } : "x");
  const bad = [undefined, null, "text", 7, [DOC], { ...DOC, note: `key ${AWS_KEY}` }, { sections: [{ items: [{ bullets: [{ text: `token ${AWS_KEY}` }] }] }] }, deep(LIMITS.resumeDocDepth + 1),
    { big: "x".repeat(LIMITS.resumeDocBytes) }, { many: Array.from({ length: LIMITS.resumeDocNodes + 1 }, () => 0) }, { ["k".repeat(LIMITS.resumeDocKey + 1)]: 1 }];
  for (const doc of bad) assert.ok([400, 422].includes((await call("POST", "/api/resume-doc", { doc })).status), JSON.stringify(doc ?? null).slice(0, 60));
  assert.equal((await call("POST", "/api/resume-doc", { id: resume.id, rev: 4, doc: { note: AWS_KEY } })).status, 422);
  assert.equal((await call("POST", "/api/resume-doc", { id: resume.id, rev: 4, name: AWS_KEY })).status, 422);
  assert.equal((await get("/api/resume-doc", { id: resume.id })).resume.rev, 4, "a refused save does not move the rev");
  assert.equal((await call("POST", "/api/resume-doc", { doc: deep(LIMITS.resumeDocDepth - 1) })).status, 200);
  const large = { text: "é".repeat(90 * 1024) };   // 180 KB as bytes: inside the cap, and larger than an ordinary request may be
  assert.equal((await call("POST", "/api/resume-doc", { doc: large })).status, 200);
  assert.ok(!rowsOf(ADA, "R").some((r) => JSON.stringify(r).includes(AWS_KEY)));
});

test("the small icons of a resume are whole PNGs in the two places they belong, and are kept as sent", async () => {
  const png = (size = 900, w = 64) => { const b = Buffer.alloc(size, 0x5a); b.write("\x89PNG\r\n\x1a\n", 0, "latin1"); b.writeUInt32BE(13, 8); b.write("IHDR", 12, "latin1"); b.writeUInt32BE(w, 16); b.writeUInt32BE(w, 20); b.write("IEND", size - 8, "latin1"); return b; };
  const data = (b, type = "image/png") => `data:${type};base64,${b.toString("base64")}`, mark = data(png());
  const make = (m, n = 1) => ({ ...DOC, header: { ...DOC.header, contact: [{ id: "c1", text: "acme.example", as: "website", label: "My site", bare: true, mark: m }] }, sections: [{ id: "s", kind: "experience", title: "Experience", column: "main", text: "", bullets: [], style: { logos: true }, items: Array.from({ length: n }, (_, i) => ({ id: `i${i}`, title: "Engineer", org: "Acme", place: "", start: "", end: "", bullets: [], mark: m })) }] });
  const made = await call("POST", "/api/resume-doc", { doc: make(mark) });
  assert.equal(made.status, 200);
  assert.deepEqual((await get("/api/resume-doc", { id: made.resume.id })).resume.doc, make(mark));
  for (const m of ["", 7, null, "https://example.com/a.png", data(png(), "image/svg+xml"), data(png(), "image/jpeg"), data(png(900, 4000)), data(png(LIMITS.resumeMark)), data(png().subarray(0, 500)), `${mark}" onerror="x`]) assert.equal((await call("POST", "/api/resume-doc", { doc: make(m) })).status, 422, String(m).slice(0, 40));
  assert.equal((await call("POST", "/api/resume-doc", { doc: make(mark, LIMITS.resumeMarks) })).status, 422, "too many");
  assert.equal((await call("POST", "/api/resume-doc-remove", { id: made.resume.id })).status, 200);
});

test("the photo of a resume is a small whole JPEG or nothing, and the layout choices come back as they were sent", async () => {
  // Long runs of mixed letters, as every photo has: they must not be taken for a key, and only in this one place.
  const jpeg = (n, end = [0xff, 0xd9]) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from(Array.from({ length: n }, (_, i) => (i * 73 + (i >> 3) * 31) % 256)), Buffer.from(end)]);
  const data = (b, type = "image/jpeg") => `data:${type};base64,${b.toString("base64")}`, photo = data(jpeg(9000));
  const design = { ...DOC.design, columns: "equal", split: 33, top: "band", heads: "rule", photo: true, pages: 1 };
  const doc = { ...DOC, id: "with-photo", design, header: { ...DOC.header, photo }, sections: [...DOC.sections, { id: "q", kind: "quote", title: "Quote", column: "side", text: "Calm in a crisis.", items: [], bullets: [{ id: "q1", text: "A colleague" }], style: { title: "none" } }] };
  const made = await call("POST", "/api/resume-doc", { doc });
  assert.equal(made.status, 200, made.error);
  assert.deepEqual((await get("/api/resume-doc", { id: made.resume.id })).resume.doc, doc);
  const bad = ["", 7, null, "https://example.com/me.jpg", data(jpeg(9000), "image/svg+xml"), data(jpeg(9000), "image/png"), data(Buffer.from("<svg onload=alert(1)>".repeat(20))), data(jpeg(9000, [0, 0])), `${photo} onerror=x`, photo.slice(0, -3), data(jpeg(LIMITS.resumePhoto)),
    data(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.from(`${" ".repeat(200)}${AWS_KEY} `), Buffer.from([0xff, 0xd9])]))];
  for (const p of bad) assert.equal((await call("POST", "/api/resume-doc", { doc: { ...doc, header: { ...doc.header, photo: p } } })).status, 422, String(p).slice(0, 40));
  for (const other of [{ ...DOC, photo }, { ...DOC, header: { ...DOC.header, title: photo } }, { ...DOC, sections: [{ photo }] }]) assert.equal((await call("POST", "/api/resume-doc", { doc: other })).status, 422, "a picture anywhere else");
  assert.equal((await call("POST", "/api/resume-doc-remove", { id: made.resume.id })).status, 200);
});

test("resumes: another person's cannot be read, saved over or removed; the count and the day's saves are capped; the export holds them", async () => {
  assert.equal((await get("/api/resume-doc", { id: resume.id }, bob)).status, 400);
  assert.equal((await call("POST", "/api/resume-doc", { id: resume.id, rev: 4, doc: DOC }, bob)).status, 400);
  assert.equal((await call("POST", "/api/resume-doc-remove", { id: resume.id }, bob)).status, 200);
  assert.equal((await get("/api/resume-doc", { id: resume.id })).resume.rev, 4);
  assert.deepEqual((await get("/api/resumes", null, bob)).resumes, []);

  const out = await get("/api/export");
  assert.equal(out.resumes.length, 5);
  assert.deepEqual(out.resumes.find((r) => r.id === resume.id).doc.header.title, "Principal");
  assert.ok(!out.text.includes("RBODY") && !out.text.includes("USER#"));

  const have = (await get("/api/resumes")).resumes.length;
  for (let i = have; i < LIMITS.resumeDocs; i += 1) assert.equal((await call("POST", "/api/resume-doc", { doc: { n: i } })).status, 200);
  assert.equal((await call("POST", "/api/resume-doc", { doc: { n: "one more" } })).status, 422);
  const counter = () => rows.get(`USER#${ADA}|COUNT#${new Date().toISOString().slice(0, 10)}`);
  counter().rdocs = LIMITS.resumeDocSavesPerDay;
  assert.equal((await call("POST", "/api/resume-doc", { id: resume.id, rev: 4, name: "Late" })).status, 429);
  counter().rdocs = 0;
  assert.equal((await call("POST", "/api/resume-doc-remove", { id: resume.id })).status, 200);
  assert.equal((await call("POST", "/api/resume-doc-remove", { id: resume.id })).status, 200, "twice is fine");
  assert.deepEqual([(await get("/api/resume-doc", { id: resume.id })).status, rows.has(`USER#${ADA}|RBODY#${resume.id}`), rows.has(`USER#${ADA}|RDOC#${resume.id}`)], [400, false, false]);
  for (const r of (await get("/api/resumes")).resumes) await call("POST", "/api/resume-doc-remove", { id: r.id });
  assert.equal(rowsOf(ADA, "R").length, 0);
});

// ---- Projects ----
let company, atlas, side;
test("a project takes the new fields, and one saved before them still reads", async () => {
  company = (await call("POST", "/api/company", { name: "Northwind", role: "Engineer", start: "2024-03" })).company;
  const made = await call("POST", "/api/project", { name: "Atlas", companyId: company.id, role: " Tech  lead ", status: "shipped", start: "2025-01", end: "2026-06", summary: "Billing, rebuilt.",
    highlights: ["Cut export time by 40%", "cut export time by 40%", "  Moved 3 teams over "], outcome: "Now the default.\n\n\n\nUsed daily.", teamSize: 6,
    links: ["https://example.com/atlas", { label: " Case  study ", url: "https://example.com/case" }, { label: "Dup", url: "https://example.com/atlas" }], tech: ["postgres", "Go"], secret: "x" });
  assert.equal(made.status, 200, made.error);
  atlas = made.project;
  assert.deepEqual([atlas.role, atlas.status, atlas.start, atlas.end, atlas.summary, atlas.highlights, atlas.outcome, atlas.teamSize, atlas.side],
    ["Tech lead", "shipped", "2025-01", "2026-06", "Billing, rebuilt.", ["Cut export time by 40%", "Moved 3 teams over"], "Now the default.\n\nUsed daily.", 6, false]);
  assert.deepEqual([atlas.links, atlas.linkList], [["https://example.com/atlas", "https://example.com/case"], [{ label: "", url: "https://example.com/atlas" }, { label: "Case study", url: "https://example.com/case" }]]);
  assert.deepEqual([atlas.images, atlas.cover, "secret" in atlas], [[], "", false]);
  // tech is tied to the skills list
  const skills = (await get("/api/skills")).skills;
  assert.deepEqual(skills.map((s) => s.name).sort(), ["Go", "postgres"]);
  assert.deepEqual(atlas.skills.map((s) => [s.id, s.name]), atlas.tech.map((name) => [skills.find((s) => s.name === name).id, name]));
  await call("POST", "/api/skill", { name: "Postgres" });   // the list's own spelling wins from here on
  assert.deepEqual((await call("POST", "/api/project", { id: atlas.id, tech: ["POSTGRES", "Kafka"] })).project.tech, ["Postgres", "Kafka"]);

  side = (await call("POST", "/api/project", { name: "Paper", side: true, status: "idea" })).project;
  assert.deepEqual([side.side, side.companyId, side.teamSize, side.role], [true, undefined, null, ""]);
  const moved = (await call("POST", "/api/project", { id: atlas.id, side: true, teamSize: null, status: "" })).project;
  assert.deepEqual([moved.side, moved.companyId, moved.teamSize, moved.status, moved.role], [true, undefined, null, "", "Tech lead"]);
  await call("POST", "/api/project", { id: atlas.id, companyId: company.id, status: "shipped" });

  for (const bad of [{ status: "done" }, { teamSize: 0 }, { teamSize: 2.5 }, { teamSize: "6" }, { start: "March" }, { start: "2026-06", end: "2025-01" }, { highlights: "one" }, { highlights: Array.from({ length: LIMITS.projectHighlights + 1 }, (_, i) => `h${i}`) },
    { summary: "s".repeat(LIMITS.projectSummary + 1) }, { links: [{ label: "l".repeat(LIMITS.projectLinkLabel + 1), url: "https://example.com" }] }, { links: Array.from({ length: LIMITS.projectLinks + 1 }, (_, i) => `https://example.com/${i}`) },
    { side: "yes" }, { outcome: `the key is ${AWS_KEY}` }, { highlights: [`${AWS_KEY}`] }, { cover: "20200101T000000000Z-000000000000" }]) {
    assert.equal((await call("POST", "/api/project", { id: atlas.id, ...bad })).status, 422, JSON.stringify(bad).slice(0, 60));
  }

  // a row as it was saved before this round
  const old = { pk: `USER#${ADA}`, sk: "PROJECT#20250101T000000000Z-0123456789ab", id: "20250101T000000000Z-0123456789ab", name: "Legacy", about: "An old one.", links: ["https://example.com/old"], tech: ["Go"], createdAt: "2025-01-01T00:00:00.000Z", updatedAt: "2025-01-01T00:00:00.000Z" };
  rows.set(`${old.pk}|${old.sk}`, old);
  const read = (await get("/api/projects")).projects.find((p) => p.id === old.id);
  assert.deepEqual([read.name, read.about, read.links, read.linkList, read.tech, read.side, read.role, read.status, read.highlights, read.teamSize, read.images, read.cover],
    ["Legacy", "An old one.", ["https://example.com/old"], [{ label: "", url: "https://example.com/old" }], ["Go"], true, "", "", [], null, [], ""]);
  assert.equal((await call("POST", "/api/project", { id: old.id, summary: "Still here." })).project.about, "An old one.");
});

test("one project is read with its company and the entries filed under it", async () => {
  const days = ["2026-01-05", "2026-03-10", "2026-03-11", "2026-06-01", "2026-11-20", "2026-12-01"];
  for (const [n, date] of days.entries()) await call("POST", "/api/entry", { text: `Atlas work ${n}`, date, projectId: atlas.id, private: n === 5 });
  await call("POST", "/api/entry", { text: "Named by hand", date: "2025-12-31", project: "atlas" });
  await call("POST", "/api/entry", { text: "Elsewhere", date: "2026-12-02", projectId: side.id });
  const one = await get("/api/project", { id: atlas.id });
  assert.deepEqual([one.status, one.project.id, one.project.images, one.project.coverUrl, one.company.name, one.expiresIn], [200, atlas.id, [], "", "Northwind", 300]);
  assert.deepEqual([one.entries.count, one.entries.firstDate, one.entries.lastDate, one.entries.latest.map((e) => e.date)], [7, "2025-12-31", "2026-12-01", days.slice(1).reverse()]);
  assert.equal(one.entries.latest[0].private, true, "the person's own view: their private entries are theirs to see");
  assert.deepEqual([(await get("/api/project", { id: side.id })).company, (await get("/api/project", { id: side.id })).entries.count], [null, 1]);
  for (const id of [undefined, "x", "PROFILE", "20200101T000000000Z-000000000000"]) assert.equal((await get("/api/project", { id })).status, 400);
  assert.equal((await get("/api/project", { id: atlas.id }, bob)).status, 400, "not another person's");
});

// ---- Ask ----
test("ask answers with the person's own entries, word for word, counted, and private ones stay out", async () => {
  await call("POST", "/api/entry", { text: "Rebuilt the Atlas export in Go.", date: "2025-11-02", projectId: atlas.id, kind: "shipped", tags: ["export"], skills: ["Go"] });
  await call("POST", "/api/entry", { text: "Learned how Atlas billing works.", date: "2026-02-14", kind: "learned", tags: ["export"] });
  const out = await call("POST", "/api/ask", { q: "atlas" });
  assert.equal(out.status, 200, out.error);
  assert.deepEqual([out.q, out.mode, out.count, out.total, out.privateLeftOut, out.range], ["atlas", "words", 8, 8, 1, { from: "2025-11-02", to: "2026-11-20" }]);
  const texts = new Set(rowsOf(ADA, "ENTRY#").map((r) => r.text));
  assert.ok(out.quotes.every((q) => texts.has(q.text) && q.private === false && /^\d{4}-\d{2}-\d{2}$/.test(q.date) && q.month === q.date.slice(0, 7)), "every quote is an entry as it was written, with its day");
  assert.ok(!out.quotes.some((q) => q.text === "Atlas work 5"), "the private entry is not there");
  const ids = new Set(out.quotes.map((q) => q.id));
  for (const group of [out.byMonth, out.byProject, out.byCompany]) {
    assert.equal(group.reduce((n, g) => n + g.count, 0), out.count, "every quote is in one group");
    assert.ok(group.every((g) => g.count === g.ids.length && g.ids.every((id) => ids.has(id))));
  }
  assert.deepEqual(out.byMonth.map((g) => g.month), ["2026-11", "2026-06", "2026-03", "2026-02", "2026-01", "2025-12", "2025-11"]);
  assert.deepEqual(out.byProject.map((g) => [g.project, g.projectId, g.company, g.count]), [["Atlas", atlas.id, "Northwind", 6], ["", "", "", 1], ["atlas", "", "", 1]], "an entry that only names a project in words is its own group");
  assert.deepEqual(out.byProject[0], { projectId: atlas.id, project: "Atlas", companyId: company.id, company: "Northwind", count: 6, ids: out.byProject[0].ids });
  assert.deepEqual(out.byCompany.map((g) => [g.company, g.count]), [["Northwind", 6], ["", 2]], "none: side projects and entries filed nowhere");
  assert.deepEqual(out.skills.find((s) => s.name === "Go"), { name: "Go", icon: out.skills.find((s) => s.name === "Go").icon, count: 1 });
  assert.deepEqual(out.followUps, [{ label: "Include 1 private entry", filter: { includePrivate: true } }, { label: "Only Atlas (6)", filter: { projectId: atlas.id } },
    { label: "Only what you worked on (7)", filter: { kind: "worked" } }, { label: "Only 2026 (6)", filter: { from: "2026-01-01", to: "2026-12-31" } }, { label: "Only #export (2)", filter: { tag: "export" } }]);
  assert.ok(Object.keys(out).every((k) => ["status", "text", "ok", "q", "mode", "count", "total", "range", "privateLeftOut", "quotes", "byMonth", "byProject", "byCompany", "skills", "followUps"].includes(k)), "no field for wording of ours");

  // each follow-up, sent back, gives what its line said
  const narrowed = await call("POST", "/api/ask", { q: "atlas", ...out.followUps[1].filter });
  assert.deepEqual([narrowed.count, narrowed.followUps.some((f) => f.filter.projectId)], [6, false]);
  assert.equal((await call("POST", "/api/ask", { q: "atlas", ...out.followUps[3].filter })).count, 6);
  assert.equal((await call("POST", "/api/ask", { q: "atlas", ...out.followUps[4].filter })).count, 2);
  const withPrivate = await call("POST", "/api/ask", { q: "atlas", ...out.followUps[0].filter });
  assert.deepEqual([withPrivate.count, withPrivate.privateLeftOut, withPrivate.quotes.filter((q) => q.private).map((q) => q.text)], [9, 0, ["Atlas work 5"]]);
  for (const bad of [{ q: "atlas", includePrivate: "true" }, { q: "atlas", includePrivate: 1 }, { q: "atlas", kind: "won" }, { q: "x".repeat(LIMITS.searchQuery + 1) }]) assert.equal((await call("POST", "/api/ask", bad)).status, 422);
});

test("ask: nothing found is said plainly and counted; an assistant never gets a private entry or a confidential name", async () => {
  const lines = await measured(async () => {
    const none = await call("POST", "/api/ask", { q: "kubernetes" });
    assert.deepEqual([none.status, none.count, none.quotes, none.range, none.byMonth, none.followUps], [200, 0, [], null, [], []]);
  });
  assert.deepEqual(lines.filter((l) => l.AskEmpty).length, 1);
  assert.ok(!JSON.stringify(lines).includes("kubernetes"), "the question is not in a metric");
  const all = await call("POST", "/api/ask", { q: "", kind: "learned" });
  assert.deepEqual([all.count, all.quotes[0].text], [1, "Learned how Atlas billing works."]);
  assert.equal((await call("POST", "/api/ask", { q: "atlas" }, bob)).count, 0, "another person's log answers nothing");

  await call("POST", "/api/company", { id: company.id, confidential: true, alias: "a billing firm" });
  const ctx = { db: fakeTable(ADA), sub: ADA, deps: { embed: async () => null } };
  const out = await ask(ctx, { q: "atlas", includePrivate: true }, { assistant: true });
  assert.deepEqual([out.privateLeftOut, out.quotes.some((q) => q.private)], [0, false], "whatever was sent");
  assert.ok(!JSON.stringify(out).includes("Atlas") && !JSON.stringify(out.quotes).includes("Northwind"), "names are replaced");
  assert.ok(out.quotes.some((q) => q.project === "a project at a billing firm" && q.company === "a billing firm"));
  assert.equal((await call("POST", "/api/ask", { q: "atlas" })).byCompany[0].company, "Northwind", "the person still sees their own names");
  const counter = rows.get(`USER#${ADA}|COUNT#${new Date().toISOString().slice(0, 10)}`);
  counter.searches = LIMITS.searchesPerDay;
  assert.equal((await call("POST", "/api/ask", { q: "atlas" })).status, 429, "a question is one of the day's searches");
});

// ---- Goals ----
let goal;
test("a goal is made, changed, its steps ticked, and listed open first", async () => {
  const job = (await call("POST", "/api/job", { title: "Staff Engineer", company: "Contoso" })).job;
  const made = await call("POST", "/api/goal", { title: "  Become a   staff engineer ", why: "More scope.\n\n\n\nMore design.", target: "2027-06", steps: [{ text: "Lead one design review" }, { text: "Write it up", done: true }], skills: ["go", "System design"], jobId: job.id, owner: BOB });
  assert.equal(made.status, 200, made.error);
  goal = made.goal;
  assert.deepEqual([goal.title, goal.why, goal.target, goal.status, goal.skills, goal.jobId, "owner" in goal], ["Become a staff engineer", "More scope.\n\nMore design.", "2027-06", "open", ["Go", "System design"], job.id, false]);
  assert.deepEqual(goal.steps.map((s) => [/^[0-9a-f]{12}$/.test(s.id), s.text, s.done, !!s.doneAt]), [[true, "Lead one design review", false, false], [true, "Write it up", true, true]]);
  assert.ok((await get("/api/skills")).skills.some((s) => s.name === "System design"), "a new skill joins the list");

  const ticked = (await call("POST", "/api/goal-step", { id: goal.id, stepId: goal.steps[0].id, done: true })).goal;
  assert.deepEqual(ticked.steps.map((s) => s.done), [true, true]);
  const at = ticked.steps[0].doneAt;
  // the list is sent again: a kept step keeps its tick, a new one is new, one left out is gone
  const edited = (await call("POST", "/api/goal", { id: goal.id, steps: [{ id: goal.steps[0].id, text: "Lead two design reviews" }, { text: "Mentor someone" }, { id: goal.steps[1].id, text: "Write it up", done: false }] })).goal;
  assert.deepEqual(edited.steps.map((s) => [s.text, s.done, s.doneAt]), [["Lead two design reviews", true, at], ["Mentor someone", false, ""], ["Write it up", false, ""]]);
  assert.deepEqual([edited.steps[0].id, edited.steps[2].id, edited.title], [goal.steps[0].id, goal.steps[1].id, goal.title]);
  assert.equal((await call("POST", "/api/goal-step", { id: goal.id, stepId: edited.steps[0].id, done: false })).goal.steps[0].doneAt, "");

  for (const bad of [{ title: "" }, { title: "t".repeat(LIMITS.goalTitle + 1) }, { title: "T", target: "next year" }, { title: "T", target: "2027-13" }, { title: "T", status: "won" }, { title: "T", steps: [{ text: "" }] }, { title: "T", steps: "one" },
    { title: "T", steps: Array.from({ length: LIMITS.goalSteps + 1 }, () => ({ text: "s" })) }, { title: "T", jobId: "20200101T000000000Z-000000000000" }, { title: "T", watchId: "20200101T000000000Z-000000000000" }, { title: `T ${AWS_KEY}` }, { title: "T", steps: [{ text: AWS_KEY }] }]) {
    assert.equal((await call("POST", "/api/goal", bad)).status, 422, JSON.stringify(bad).slice(0, 60));
  }
  for (const bad of [{ id: goal.id, stepId: "000000000000", done: true }, { id: goal.id, stepId: "x", done: true }, { id: "20200101T000000000Z-000000000000", stepId: goal.steps[0].id, done: true }]) assert.equal((await call("POST", "/api/goal-step", bad)).status, 400);
  assert.equal((await call("POST", "/api/goal", { id: goal.id })).status, 400);

  const later = (await call("POST", "/api/goal", { title: "Speak at a meetup", target: "2027-09-15" })).goal, sooner = (await call("POST", "/api/goal", { title: "Ship Paper", target: "2027-01-31" })).goal;
  const done = (await call("POST", "/api/goal", { title: "Learn Go", target: "2026-01", status: "done" })).goal, someday = (await call("POST", "/api/goal", { title: "Write a book" })).goal;
  assert.deepEqual((await get("/api/goals")).goals.map((g) => g.id), [sooner.id, goal.id, later.id, someday.id, done.id], "open first, the nearest target first, no date last");
  assert.equal((await call("POST", "/api/goal", { id: goal.id, jobId: "" })).goal.jobId, undefined);
  await call("POST", "/api/goal", { id: goal.id, jobId: job.id });
});

test("goals: the plan takes the first open one when the profile names no role; another person's stay theirs; export and limit", async () => {
  const plan = (await get("/api/plan")).plan;
  const first = (await get("/api/goals")).goals[0];
  assert.deepEqual(plan.goal, { title: "Ship Paper", company: "", from: "goal", goalId: first.id, target: "2027-01-31", steps: { done: 0, total: 0 } });
  assert.ok(!plan.steps.some((s) => s.id === "goal"), "there is a goal, so no step to set one");
  await call("POST", "/api/goal", { id: first.id, status: "paused" });
  assert.deepEqual((await get("/api/plan")).plan.goal, { title: "Become a staff engineer", company: "Contoso", from: "goal", goalId: goal.id, target: "2027-06", steps: { done: 0, total: 3 } });
  await call("POST", "/api/me", { targetRole: "Staff Engineer" });
  assert.deepEqual((await get("/api/plan")).plan.goal, { title: "Staff Engineer", company: "", from: "profile" }, "the profile's role comes first");

  assert.deepEqual((await get("/api/goals", null, bob)).goals, []);
  assert.equal((await call("POST", "/api/goal", { id: goal.id, title: "Mine now" }, bob)).status, 400);
  assert.equal((await call("POST", "/api/goal-step", { id: goal.id, stepId: goal.steps[0].id, done: true }, bob)).status, 400);
  assert.equal((await call("POST", "/api/goal-remove", { id: goal.id }, bob)).status, 200);
  assert.equal((await get("/api/goals")).goals.length, 5);
  assert.deepEqual((await get("/api/plan", null, bob)).plan.goal, { title: "", company: "", from: "" });

  assert.deepEqual((await get("/api/export")).goals.map((g) => g.title).sort(), ["Become a staff engineer", "Learn Go", "Ship Paper", "Speak at a meetup", "Write a book"]);
  for (let i = 5; i < LIMITS.goals; i += 1) assert.equal((await call("POST", "/api/goal", { title: `Goal ${i}` })).status, 200);
  assert.equal((await call("POST", "/api/goal", { title: "One more" })).status, 422);
  assert.equal((await call("POST", "/api/goal-remove", { id: goal.id })).status, 200);
  assert.equal((await get("/api/goals")).goals.some((g) => g.id === goal.id), false);
});

test("the new routes are counted by name, and need a token", async () => {
  const lines = await measured(async () => { await get("/api/resumes"); await get("/api/goals"); await call("POST", "/api/ask", { q: "", kind: "helped" }, bob); await get("/api/files"); });
  assert.deepEqual(lines.filter((l) => l.Calls).map((l) => l.Route), ["GET resumes", "GET goals", "POST ask", "GET files"]);
  for (const [method, path] of [["GET", "/api/resumes"], ["GET", "/api/resume-doc"], ["POST", "/api/resume-doc"], ["POST", "/api/resume-doc-remove"], ["GET", "/api/files"], ["GET", "/api/file"], ["POST", "/api/file-start"], ["POST", "/api/file-done"],
    ["POST", "/api/file-remove"], ["GET", "/api/project"], ["POST", "/api/ask"], ["GET", "/api/goals"], ["POST", "/api/goal"], ["POST", "/api/goal-step"], ["POST", "/api/goal-remove"]]) {
    assert.equal((await call(method, path, { id: "x" }, null)).status, 401, path);
  }
});
