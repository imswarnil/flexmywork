// The names of the site, and who wins at flexmywork.com/<word>: a page of the site always, a person's page after that.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import { RESERVED } from "../src/names.mjs";
import { HANDLE } from "../src/scope.mjs";
import { build, names } from "../../../infra/build-rewrite.mjs";
import { CASES, eventOf, wrong } from "../../../infra/rewrite-cases.mjs";

const run = (code) => { const box = {}; vm.runInNewContext(code, box); return (one) => { const out = box.handler(eventOf(one)); return JSON.parse(JSON.stringify(out)); }; };
const answer = run(build());

test("every page and folder of the site has its name in the list", () => {
  const at = (path) => new URL(`../../../apps/web/${path}`, import.meta.url), top = new Set();
  for (const from of ["src/pages", "public"]) for (const f of readdirSync(at(from), { withFileTypes: true })) if (f.isDirectory() || /\.(astro|mdx?|html)$/.test(f.name)) top.add(f.name.replace(/\.(astro|mdx?|html)$/, ""));
  if (existsSync(at("dist"))) for (const f of readdirSync(at("dist"), { withFileTypes: true })) if (f.isDirectory()) top.add(f.name);
  assert.ok(top.has("pricing") && top.has("blog"));
  for (const name of top) if (HANDLE.test(name)) assert.ok(RESERVED.has(name), `${name}: add it to SITE in services/app/src/names.mjs`);
});
test("the names are plain, and the ones a stranger could pass off as us are there", () => {
  for (const name of RESERVED) assert.match(name, /^[a-z0-9][a-z0-9-]*$/);
  for (const name of "admin app api docs login signin signup support help security billing status about legal team press jobs careers www mail assets media well-known flexa flexmywork claude anthropic google".split(" ")) assert.ok(RESERVED.has(name), name);
  assert.equal(names.length, new Set(names).size);
});
test("CloudFront: the site's names win, one word that could be a handle is a person's page, and the older address moves", () => {
  for (const one of CASES) assert.equal(wrong(one, answer(one)), "", one.slice(0, 2).join(""));
  for (const name of names) if (name !== "projects") assert.equal(answer(["flexmywork.com", `/${name}`]).uri, `/${name}/index.html`, name);
});
test("the file as it stands in the repository takes no address for a handle", () => {
  const bare = run(readFileSync(new URL("../../../infra/cf-rewrite.js", import.meta.url), "utf8"));
  assert.equal(bare(["flexmywork.com", "/asha"]).uri, "/asha/index.html");
  assert.equal(bare(["app.flexmywork.com", "/p/asha"]).uri, "/p/index.html");
});
