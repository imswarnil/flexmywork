// The HTML reader on the kind of markup real pages have: untidy, unclosed, and sometimes hostile.
import { test } from "node:test";
import assert from "node:assert/strict";
import { read, join, toText, decodeEntities, tokens } from "../src/html.mjs";
import { readPage } from "../src/page.mjs";
import { parseResume } from "../src/resume.mjs";
import { LIMITS } from "../src/limits.mjs";
import { MAYA, TOMAS } from "./samples.mjs";

test("headings, paragraphs and lists come out as plain text with marks", () => {
  const text = toText(`<h1>Senior   Engineer</h1><p>We build <b>small</b>,
    <em>plain</em> tools.</p><h2>What you do</h2><ul><li>Ship <a href="/x">things</a></li><li><p>Write it down</p></li></ul>
    <ol><li>First<ul><li>Inner</li></ul></li><li>Second</li></ol><p>Line one<br>line two</p><table><tr><th>Level</th><th>Pay</th></tr><tr><td>L4</td><td>High</td></tr></table>`);
  assert.equal(text, "# Senior Engineer\n\nWe build small, plain tools.\n\n## What you do\n\n- Ship things\n- Write it down\n1. First\n  - Inner\n2. Second\n\nLine one\nline two\n\nLevel | Pay\n\nL4 | High");
});

test("what is inside a script or a style is never text, however it is written", () => {
  const tricky = [
    `<p>Keep</p><script>var a = "</p><p>LEAK</p>"; if (a < b) { x = "<b>LEAK</b>" }</script><p>this</p>`,
    `<p>Keep</p><SCRIPT type="text/javascript">document.write("<p>LEAK</p>")</SCRIPT><p>this</p>`,
    `<p>Keep</p><script>// </scripty> LEAK \n let s = '<\\/script>';</script ><p>this</p>`,
    `<p>Keep</p><style>p::after { content: "LEAK > <p>LEAK</p>" }</style><p>this</p>`,
    `<p>Keep</p><script data-x="a > b" src="x.js">LEAK</script><p>this</p>`,
    `<p>Keep</p><!-- <p>LEAK</p> --><!-- a > b LEAK --><p>this</p>`,
    `<p>Keep</p><noscript><p>LEAK</p><img src="LEAK"></noscript><p>this</p>`,
    `<p>Keep</p><template><p>LEAK</p></template><svg><title>LEAK</title><text>LEAK</text></svg><p>this</p>`,
    `<p>Keep</p><iframe src="x"><p>LEAK</p></iframe><textarea>LEAK</textarea><p>this</p>`,
    `<p title="a > LEAK" data-y='<script>LEAK</script>'>Keep</p><p>this</p>`,
    `<p>Keep</p><script\n>LEAK</script\n\t foo="bar"><p>this</p>`,
    `<p>Keep</p><script>LEAK<script>LEAK</script><p>this</p>`,
    `<p>Keep</p><p>this</p><script>LEAK never closed`,
    `<p>Keep</p><p>this</p><!-- LEAK never closed`,
    `<p>Keep</p><p>this</p><style>LEAK`,
  ];
  for (const html of tricky) {
    const text = toText(html);
    assert.ok(!text.includes("LEAK"), html.slice(0, 60));
    assert.deepEqual(text.split("\n\n").filter((l) => l === "Keep" || l === "this"), ["Keep", "this"], html.slice(0, 60));
  }
  assert.equal(toText(`<p>1 < 2 and 3 > 2 &amp; &lt;b&gt; &#169; &#x2014; &nbsp;x&bogus; &#0; &#xD800;</p>`), "1 < 2 and 3 > 2 & <b> © — x&bogus;");
  assert.equal(decodeEntities("&lt;script&gt;"), "<script>", "decoded text is text: it is never read as markup again");
  assert.equal(toText("&lt;script&gt;alert(1)&lt;/script&gt; fine"), "<script>alert(1)</script> fine");
});

test("page furniture and cookie notices are left out", () => {
  const text = toText(`<header><nav><a>Home</a><a>Jobs</a></nav></header>
    <div id="cookie-banner" class="x"><div><p>We use cookies</p></div><button>Accept</button></div>
    <div class="onetrust-consent-sdk"><p>Manage consent</p></div><aside>Related</aside>
    <div role="dialog"><p>Subscribe!</p></div><p hidden>Hidden</p><p style="display: none">Gone</p><span aria-hidden="true">Icon</span>
    <main><h1>Role</h1><p>Real words.</p><form><input value="q"><button>Apply</button></form><div class="cookieless-analytics"><p>Kept: not a cookie notice.</p></div></main>
    <footer><p>© Example</p></footer>`);
  assert.equal(text, "# Role\n\nReal words.\n\nKept: not a cookie notice.");
});

test("it never falls over, and never takes long, on broken or huge input", () => {
  for (const html of ["", "<", "<<<>>>", "<p", "</", "</p", "<p a=", "<p a='", "<!", "<!--", "<a href=\"", "<script", "<p =x>ok", "<p / / >ok</p / >", "<p __proto__=x constructor=y>ok</p>", "\u0000<p>ok", "<p>ok</p></p></div></main></ul></li>"]) {
    assert.doesNotThrow(() => [...tokens(html)], html);
    assert.ok(typeof toText(html) === "string");
  }
  assert.equal(toText("<p __proto__=x constructor=y>ok</p>"), "ok");
  const started = Date.now();
  toText("<div>".repeat(100000) + "deep" + "<p>x".repeat(50000) + "<".repeat(100000) + "<a b=".repeat(20000) + "<!--".repeat(50000));
  toText("<script>" + "</scrip ".repeat(100000));
  assert.ok(Date.now() - started < 3000, "one pass, whatever the page");
});

const POSTING = `<!doctype html><html><head><title>Senior Backend Engineer | Northwind Careers</title>
<meta property="og:site_name" content="Northwind Labs"><meta charset="utf-8">
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebSite","name":"Northwind"},{"@type":"JobPosting","title":"Senior Backend Engineer",
"hiringOrganization":{"@type":"Organization","name":"Northwind Labs"},"employmentType":["FULL_TIME"],"jobLocationType":"TELECOMMUTE",
"jobLocation":{"@type":"Place","address":{"@type":"PostalAddress","addressLocality":"Pune","addressRegion":"MH","addressCountry":{"@type":"Country","name":"India"}}},
"description":"&lt;p&gt;We move freight data.&lt;/p&gt;&lt;h3&gt;What you bring&lt;/h3&gt;&lt;ul&gt;&lt;li&gt;Five years of Go or Java&lt;/li&gt;&lt;li&gt;Clear writing&lt;/li&gt;&lt;/ul&gt;&lt;h3&gt;Benefits&lt;/h3&gt;&lt;ul&gt;&lt;li&gt;Books&lt;/li&gt;&lt;/ul&gt;&lt;script&gt;LEAK()&lt;/script&gt;"}]}</script>
<script>window.dataLayer = ["LEAK"]</script></head>
<body><nav>Jobs · About</nav><main><h1>Senior Backend Engineer</h1><p>We move freight data.</p></main><footer>© Northwind</footer></body></html>`;

test("a job posting that says what it is (JSON-LD) is read from that", () => {
  const page = readPage(POSTING, "https://www.northwind.example/jobs/42");
  assert.deepEqual([page.title, page.site, page.truncated], ["Senior Backend Engineer", "Northwind Labs", false]);
  assert.equal(page.text, "# Senior Backend Engineer\n\nWe move freight data.");
  assert.deepEqual(page.job, { title: "Senior Backend Engineer", company: "Northwind Labs", place: "Remote; Pune, MH, India", type: "Full-time",
    description: "We move freight data.\n\n### What you bring\n\n- Five years of Go or Java\n- Clear writing\n\n### Benefits\n\n- Books", requirements: ["Five years of Go or Java", "Clear writing"] });
  assert.ok(!JSON.stringify(page).includes("LEAK"));
});

test("without JSON-LD the posting is read from its headings and lists; a page that is not a job has none", () => {
  const page = readPage(`<html><head><title>Data Analyst at Lumen Freight</title></head><body><div class="sidebar">Other jobs</div><article><h1>Data Analyst</h1>
    <p>Location: Bengaluru, India</p><p>This is a full time role.</p><p><strong>Requirements:</strong></p><ul><li>SQL you can explain</li><li>Two years with dashboards</li></ul>
    <h2>How to apply</h2><ul><li>Send a note</li></ul></article></body></html>`, "https://jobs.lumen.example/data-analyst");
  assert.deepEqual([page.job.title, page.job.company, page.job.place, page.job.type, page.job.requirements], ["Data Analyst", "Lumen Freight", "Bengaluru, India", "Full-time", ["SQL you can explain", "Two years with dashboards"]]);
  assert.equal(page.site, "jobs.lumen.example");
  const blog = readPage("<html><head><title>How we log work</title></head><body><article><h1>How we log work</h1><p>A long read about writing things down every day.</p></article></body></html>", "https://example.com/blog/log");
  assert.deepEqual([blog.job, blog.title], [null, "How we log work"]);
  for (const ld of ["{not json", "[]", "null", '{"@type":"JobPosting"}', '{"@type":"JobPosting","title":{"a":1},"hiringOrganization":7,"jobLocation":[null,5,"Pune"],"description":["x"],"employmentType":{"x":1}}']) {
    assert.doesNotThrow(() => readPage(`<script type="application/ld+json">${ld}</script><p>x</p>`, "https://example.com/"), ld);
  }
  const long = readPage(`<main>${"<p>word word word word word word word word word word</p>".repeat(1000)}</main>`, "https://example.com/");
  assert.deepEqual([long.text.length, long.truncated], [LIMITS.pageText, true]);
});

test("a resume's text becomes sections, jobs with dates and bullets, education and skills", () => {
  const a = parseResume(MAYA);
  assert.equal(a.name, "Maya Okafor");
  assert.equal(a.summary, "Backend engineer with six years of building payment systems. Likes small services and clear logs.");
  assert.deepEqual(a.experience, [
    { title: "Senior Software Engineer", company: "Northwind Labs", place: "Pune", start: "2022-01", end: "", current: true, bullets: ["Rebuilt the settlement job, cutting its run time from four hours to twenty minutes.", "Mentored three engineers."] },
    { title: "Software Engineer", company: "Lumen Freight Pvt. Ltd.", place: "", start: "2018-06", end: "2021-12", current: false, bullets: ["Wrote the tracking API used by 40 carriers.", "Moved the monolith's reports to a queue."] },
  ]);
  assert.deepEqual(a.education, [{ school: "Riverbend Institute of Technology", degree: "B.Tech in Computer Science", start: "2014", end: "2018", lines: [] }]);
  assert.deepEqual(a.skills, ["Python", "Go", "SQL", "PostgreSQL", "Kafka", "Docker", "Terraform"]);
  assert.deepEqual(a.other, [{ heading: "CERTIFICATIONS", lines: ["AWS Certified Developer (2023)"] }]);

  const b = parseResume(TOMAS);
  assert.equal(b.name, "Tomás Reyes");
  assert.equal(b.summary, "Designer who ships. Ten years across fintech and health.");
  assert.deepEqual(b.experience.map((j) => [j.title, j.company, j.start, j.end, j.current, j.bullets.length]), [["Lead Product Designer", "Harbor Health", "2020-03", "", true, 2], ["Product Designer", "Brightwave Studio", "2015", "2020", false, 2]]);
  assert.deepEqual(b.education, [{ school: "University of Lakemont", degree: "Bachelor of Design", start: "2011", end: "2015", lines: [] }]);
  assert.deepEqual(b.skills, ["Figma", "Prototyping", "User research", "Design systems"]);
  assert.deepEqual(b.other, [{ heading: "Languages", lines: ["Spanish, English"] }]);
});

test("a resume we cannot make sense of gives empty parts, not an error", () => {
  for (const text of ["", "just one line", "\n\n\n", "EXPERIENCE", "Experience\n\n•\n• \n2020 - 2021", "x".repeat(60000), "Skills\n" + "a,".repeat(5000), "(".repeat(2000) + "2020 - 2021"]) {
    const out = parseResume(text);
    assert.ok(Array.isArray(out.experience) && Array.isArray(out.skills) && out.skills.length <= 100, text.slice(0, 20));
  }
  assert.deepEqual(parseResume("call 2020-2021-555 now"), { name: "", headline: "", place: "", links: [], summary: "", experience: [], education: [], skills: [], projects: [], other: [] });
});

test("a resume gives a headline, a place, links and projects, and reads more ways of writing a date", () => {
  const out = parseResume(`Lee Wong
Staff Engineer
Berlin, Germany · lee@example.com · +49 30 0000000 · linkedin.com/in/lee-example · https://lee.example.com

Experience
Engineer, Acme Inc.   2019-04 - 2021/06
- Did things.
Developer | Beta GmbH | Mar '17 – Feb '19
- More.
Intern | Gamma Co | 06-2015 to 12-2015
- Learned.

Personal Projects
Bird cam | github.com/lee-example/birdcam
A camera that counts birds at the feeder.
Tech: Python, OpenCV, Raspberry Pi

Trail maps (2020 - 2021)
- Offline maps for hikers.
- Built with: Swift, MapKit

Certifications
AWS Certified Developer
`);
  assert.deepEqual([out.name, out.headline, out.place, out.links], ["Lee Wong", "Staff Engineer", "Berlin, Germany", ["linkedin.com/in/lee-example", "https://lee.example.com"]]);
  assert.ok(!JSON.stringify([out.headline, out.place, out.links]).includes("@") && !JSON.stringify(out).includes("+49"), "no address and no phone number is kept");
  assert.deepEqual(out.experience.map((e) => [e.title, e.company, e.start, e.end]), [["Engineer", "Acme Inc.", "2019-04", "2021-06"], ["Developer", "Beta GmbH", "2017-03", "2019-02"], ["Intern", "Gamma Co", "2015-06", "2015-12"]]);
  assert.deepEqual(out.projects, [
    { name: "Bird cam", about: "A camera that counts birds at the feeder.", tech: ["Python", "OpenCV", "Raspberry Pi"], links: ["github.com/lee-example/birdcam"] },
    { name: "Trail maps", about: "Offline maps for hikers.", tech: ["Swift", "MapKit"], links: [] },
  ]);
  assert.deepEqual(out.other, [{ heading: "Certifications", lines: ["AWS Certified Developer"] }], "projects are no longer among the rest");
  const maya = parseResume(MAYA), tomas = parseResume(TOMAS);
  assert.deepEqual([maya.headline, maya.place, maya.links, maya.projects], ["", "Pune, India", [], []], "an email address or a phone number is never taken as a link");
  assert.deepEqual([tomas.headline, tomas.place], ["Product Designer", ""]);
});
