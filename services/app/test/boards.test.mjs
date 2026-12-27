// The open lists of hiring systems: which link leads to which list, what a page points at, and that nothing
// written on a page or in a link can send us to another host.
import { test } from "node:test";
import assert from "node:assert/strict";
import { boardOf, boardIn, boardOpenings, jobAt } from "../src/boards.mjs";
import { readOpenings } from "../src/watch.mjs";
import { readPage } from "../src/page.mjs";
import { makeFetchBoard } from "../src/fetch.mjs";

const HOSTS = /^https:\/\/(boards-api\.greenhouse\.io|api\.lever\.co|api\.ashbyhq\.com|api\.smartrecruiters\.com|apply\.workable\.com|[a-z0-9-]+\.recruitee\.com)\//;

test("a link to a hiring system leads to its open list", () => {
  const want = {
    "https://job-boards.greenhouse.io/acme": "https://boards-api.greenhouse.io/v1/boards/acme/jobs", "https://boards.greenhouse.io/acme/jobs/12?gh_jid=12": "https://boards-api.greenhouse.io/v1/boards/acme/jobs",
    "https://boards.greenhouse.io/embed/job_board?for=acme": "https://boards-api.greenhouse.io/v1/boards/acme/jobs", "https://jobs.lever.co/acme/": "https://api.lever.co/v0/postings/acme?mode=json&limit=200",
    "https://jobs.ashbyhq.com/acme?x=1": "https://api.ashbyhq.com/posting-api/job-board/acme", "https://careers.smartrecruiters.com/Acme": "https://api.smartrecruiters.com/v1/companies/Acme/postings?limit=100",
    "https://apply.workable.com/acme/": "https://apply.workable.com/api/v1/widget/accounts/acme", "https://acme.recruitee.com/": "https://acme.recruitee.com/api/offers/",
  };
  for (const [link, list] of Object.entries(want)) assert.equal(boardOf(link)?.list, list, link);
});

test("no link or page can choose where we go", () => {
  for (const bad of ["https://evil.example/jobs.lever.co/acme", "https://jobs.lever.co.evil.example/acme", "https://jobs.lever.co/", "https://jobs.lever.co/..%2f..%2fx", "https://evil.example/?u=https://jobs.ashbyhq.com/acme", "https://a.b.recruitee.com/", "http://jobs.lever.co/acme", "https://www.recruitee.com/"]) assert.equal(boardOf(bad), null, bad);
  for (const name of ["acme@evil.example", "acme/../../x", "acme%2f..", "acme?x=", "127.0.0.1", "acme.evil.example#"]) {
    const found = boardIn(`<a href="https://jobs.lever.co/${name}">Jobs</a>`);
    if (found) { assert.match(found.list, HOSTS); assert.match(found.name, /^[a-z0-9_-]+$/i); }
  }
});

test("a company's own page points at its system, in a link or in a script", () => {
  assert.equal(boardIn('<script src="https://boards.greenhouse.io/embed/job_board/js?for=acme"></script>').list, "https://boards-api.greenhouse.io/v1/boards/acme/jobs");
  assert.equal(boardIn('{"url":"https:\\/\\/jobs.lever.co\\/acme\\/abc"}').name, "acme");
  assert.equal(boardIn('<a href="https://jobs.ashbyhq.com/other">x</a><a href="https://jobs.ashbyhq.com/acme/1">x</a><a href="https://jobs.ashbyhq.com/acme/2">x</a>').name, "acme", "the one named most");
  assert.equal(boardIn("<p>We are hiring</p>"), null);
});

test("a list becomes titles, safe links and places", () => {
  const gh = { system: "greenhouse", name: "acme" }, at = "https://acme.example/careers";
  const out = boardOpenings(gh, JSON.stringify({ jobs: [
    { id: 1, title: "Backend  Engineer", absolute_url: "https://acme.example/jobs/1", location: { name: "Pune" } }, { id: 2, title: "backend engineer", absolute_url: "https://acme.example/jobs/2", location: { name: "Berlin" } },
    { id: 3, title: "Designer", absolute_url: "https://evil.example/3" }, { id: 4, title: "Writer", absolute_url: "javascript:alert(1)" }, { title: "" }, null] }), at);
  assert.deepEqual(out, [{ title: "Backend Engineer", url: "https://acme.example/jobs/1", place: "Pune · Berlin" }, { title: "Designer", url: "https://job-boards.greenhouse.io/acme/jobs/3", place: "" }, { title: "Writer", url: "https://job-boards.greenhouse.io/acme/jobs/4", place: "" }]);
  for (const text of ["", "[]", "{}", "null", "<html>", '{"jobs":"x"}']) assert.deepEqual(boardOpenings(gh, text, at), [], text);
});

test("the list is used when it is there, and the page's own links when it is not", async () => {
  const page = '<a href="/jobs/1">Data Analyst</a><script src="https://boards.greenhouse.io/embed/job_board/js?for=acme"></script>', asked = [];
  const deps = (list) => ({ fetchPage: async (url) => { asked.push(url); return { url, html: page }; }, fetchBoard: async (url) => { asked.push(url); return { url, text: await list() }; } });
  const jobs = () => JSON.stringify({ jobs: [{ id: 1, title: "Data Analyst" }, { id: 2, title: "Office Manager" }] });
  assert.equal((await readOpenings(deps(jobs), "https://acme.example/careers")).found.length, 2);
  assert.deepEqual((await readOpenings(deps(() => { throw new Error("down"); }), "https://acme.example/careers")).found.map((o) => o.title), ["Data Analyst"]);
  asked.length = 0;
  await readOpenings(deps(jobs), "https://boards.greenhouse.io/acme");
  assert.deepEqual(asked, ["https://boards-api.greenhouse.io/v1/boards/acme/jobs?content=true"], "the page itself is not read when the link is the system's own");
});

test("the list is fetched under the same rules: public addresses, JSON only, no redirect", async () => {
  const get = (address, res) => makeFetchBoard({ resolve: async () => [{ address, family: 4 }], open: async () => ({ status: 200, headers: { "content-type": "application/json" }, body: [Buffer.from("[]")], close() {}, ...res }) })("https://api.lever.co/v0/postings/acme");
  assert.equal((await get("93.184.216.34")).text, "[]");
  await assert.rejects(get("169.254.169.254"), { name: "Refused" });
  await assert.rejects(get("93.184.216.34", { headers: { "content-type": "text/html" } }), { name: "Refused" });
  await assert.rejects(get("93.184.216.34", { status: 302, headers: { location: "https://example.com/" } }), { name: "Refused" });
});

test("one job is read from the system's open data, through the same reader as any page", () => {
  const id = "d3bc1ced-3ce4-4086-a050-555055dbb1ff", link = `https://jobs.ashbyhq.com/acme/${id}`, job = jobAt(link);
  assert.equal(job.at, "https://api.ashbyhq.com/posting-api/job-board/acme");
  const page = readPage(job.page(JSON.stringify({ jobs: [{ id, title: "Engineer </script><b>", location: "Pune", descriptionHtml: "<h2>What we ask</h2><ul><li>Five years of Node.js</li></ul><script>bad()</script>" }] })), link);
  assert.match(page.text, /Five years of Node\.js/);
  assert.doesNotMatch(page.text, /bad\(\)|JobPosting/);
  assert.deepEqual([page.job.company, page.job.place], ["Acme", "Pune"]);
  assert.equal(jobAt(`https://jobs.lever.co/acme/${id}`).at, `https://api.lever.co/v0/postings/acme/${id}`);
  assert.equal(jobAt("https://job-boards.greenhouse.io/acme/jobs/42?gh_jid=42").at, "https://boards-api.greenhouse.io/v1/boards/acme/jobs/42");
  for (const bad of ["https://jobs.lever.co/acme", "https://jobs.lever.co/acme/../x", "https://evil.example/jobs.lever.co/acme/" + id, "https://boards.greenhouse.io/acme/jobs/42x"]) assert.equal(jobAt(bad), null, bad);
  for (const body of ["", "null", "[]", '{"jobs":[]}']) assert.equal(job.page(body), "", body);
});
