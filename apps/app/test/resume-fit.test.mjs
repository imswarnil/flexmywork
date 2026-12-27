// What of a resume leaves the browser when somebody asks for help with it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// The app's own way of naming files, for node: "./x" is x.ts, and nothing is ever reported.
registerHooks({ resolve: (name, context, next) => (name === "@/lib/analytics" ? { url: "data:text/javascript,export const track = () => {};", shortCircuit: true } : next(/^\.\/[\w-]+$/.test(name) ? `${name}.ts` : name, context)) });
const { fitBody, wordsOfResume, workLines } = await import("../src/data/resume-fit.ts");

const line = (id, text, more) => ({ id, text, ...more });
const sec = (id, kind, more) => ({ id, kind, title: kind, text: "", items: [], bullets: [], column: "main", ...more });
const doc = { header: { name: "Asha Rao", title: "Engineer", contact: [line("c", "asha@example.com")] }, sections: [
  sec("s1", "summary", { text: "Engineer who **ships**." }),
  sec("s2", "experience", { items: [{ id: "i1", title: "Engineer", org: "Paper Co", place: "", start: "2020", end: "2022", bullets: [line("a", "Moved the **billing** job to a queue", { from: { id: "e1", date: "2021-01-01" } }), line("b", "Fixed bugs"), line("h", "Hidden line about the work", { hidden: true })] }] }),
  sec("s3", "education", { bullets: [line("d", "Studied at the town college")] }),
  sec("s4", "projects", { hidden: true, bullets: [line("e", "A project nobody should see")] }),
] };

test("only shown lines about work go, as plain words, each with the entry behind it", () => {
  assert.deepEqual(workLines(doc), [{ id: "a", text: "Moved the billing job to a queue", from: "e1" }]);
  const body = fitBody(doc, { title: "Engineer", company: "Pen Co", text: "x".repeat(20000) }, ["e2", "e2", "e3"]);
  assert.deepEqual([body.summary, body.entries, body.job.text.length], ["Engineer who ships.", ["e2", "e3"], 6000]);
});

test("no name, address, school or hidden part is ever sent", () => {
  const all = JSON.stringify(fitBody(doc, { title: "t", company: "c", text: "" }, [])) + wordsOfResume(doc);
  for (const no of ["Asha", "example.com", "college", "Hidden line", "nobody"]) assert.equal(all.includes(no), false, no);
  assert.match(wordsOfResume(doc), /Engineer, Paper Co, 2020 to 2022\n- Moved the billing job/);
});
