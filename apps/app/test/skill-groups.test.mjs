// Skills: the group guessed from a name, and the one choice of how well with the fields it is saved in.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { guessGroup, wayOf, savedAs, wayRank, WAYS, GROUPS, GROUP_NAME } from "../src/data/skill-groups.ts";

const list = JSON.parse(readFileSync(new URL("../src/data/skill-list.json", import.meta.url), "utf8"));
const products = new Set(list.flatMap(([, ...n]) => n.map((x) => x.toLowerCase())));
const group = (name) => guessGroup(name, products.has(name.toLowerCase()));

test("a skill is put where a person would look for it", () => {
  const want = {
    code: ["TypeScript", "React", "Go", "Node.js", "SQL", "Python 3", "Python (Django)", "C++", "CSS"], tool: ["Docker", "Figma", "AWS", "PostgreSQL", "Excel", "Jira", "Kubernetes", "Salesforce"],
    technical: ["System design", "Backend APIs", "Migrations", "Performance", "Code review", "On-call and incidents", "Testing", "CI/CD", "Technical writing", "Machine learning", "Observability"],
    managerial: ["Leadership", "People management", "Project management", "Hiring", "Agile", "Scrum", "Stakeholder management", "Budgeting"],
    interpersonal: ["Negotiation", "Public speaking", "Mentoring", "Communication", "Coaching", "Writing"], domain: ["Accounting", "GST", "Nursing", "Logistics", "Supply chain", "SEO", "Something nobody has heard of"], spoken: ["English", "Hindi", "Portuguese (fluent)", "Sign language"],
  };
  for (const [g, names] of Object.entries(want)) for (const n of names) assert.equal(group(n), g, n);
  assert.deepEqual(Object.keys(GROUP_NAME), [...GROUPS]);
});

test("one choice covers what was a level, hands-on and learning, and old answers read the same", () => {
  assert.deepEqual([{ wantToLearn: true, level: "expert" }, { level: "beginner" }, { level: "intermediate" }, { level: "advanced" }, { level: "expert" }, {}].map(wayOf), ["learning", "basics", "own", "own", "asked", ""]);
  for (const w of WAYS) { const s = savedAs(w); assert.equal(wayOf(s), w); assert.ok(!(s.wantToLearn && s.level), "learning never has a level"); }
  assert.deepEqual(savedAs(""), { wantToLearn: false, level: "" });
  assert.equal(savedAs("own", { level: "advanced" }).level, "advanced", "an older answer is not lowered by saying the same again");
  assert.deepEqual(["", ...WAYS].map(wayRank), [0, 0, 1, 2, 3]);
});
