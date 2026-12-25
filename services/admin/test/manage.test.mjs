// The parts of the admin API that change things, checked without AWS.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { SESv2Client } from "@aws-sdk/client-sesv2";
import { S3Client } from "@aws-sdk/client-s3";

const person = (email, extra = {}) => ({ email, status: "active", token: "tok-" + email, topics: new Set(["product", "tips"]), segments: new Set(["waitlist"]), createdAt: "2026-12-20T00:00:00.000Z", ...extra });
const list = new Map([
  ["ada@example.com", person("ada@example.com")],
  ["bob@example.com", person("bob@example.com", { topics: new Set(["tips"]) })],
  ["cy@example.com", person("cy@example.com", { status: "unsubscribed" })],
  ["#stats", { email: "#stats", visits: 3 }],
]);
const contact = new Map([["m1", { id: "m1", createdAt: "2026-12-24T09:00:00.000Z", status: "new", name: "Dee", email: "dee@example.com", message: "When does it open?" }]]);
const sent = [], stored = [];
// a small stand-in for the update language: SET a = :x, a = if_not_exists(a, :x), list_append; ADD; REMOVE
function apply(item, i) {
  const n = (k) => (i.ExpressionAttributeNames || {})[k] || k, v = i.ExpressionAttributeValues || {};
  const [, set = "", rest = ""] = i.UpdateExpression.match(/^(?:SET (.*?))?((?: ?(?:ADD|REMOVE) .*)*)$/s) || [];
  for (const part of set.split(/,(?![^(]*\))/).map((x) => x.trim()).filter(Boolean)) {
    const [left, right] = part.split(/\s*=\s*/), key = n(left);
    if (right.startsWith("if_not_exists")) { if (item[key] === undefined) item[key] = v[right.match(/(:\w+)\)/)[1]]; }
    else if (right.startsWith("list_append")) item[key] = [...(item[key] || []), ...v[right.match(/, (:\w+)\)$/)[1]]];
    else item[key] = v[right];
  }
  for (const m of rest.matchAll(/(ADD|REMOVE) ([^A-Z]*(?:(?!ADD|REMOVE).)*)/gs)) for (const piece of m[2].split(",").map((x) => x.trim()).filter(Boolean)) {
    if (m[1] === "REMOVE") delete item[n(piece)]; else { const [k, val] = piece.split(/\s+/); item[n(k)] = (item[n(k)] || 0) + v[val]; }
  }
}
mock.method(DynamoDBDocumentClient.prototype, "send", async (cmd) => {
  const i = cmd.input, name = cmd.constructor.name, v = i.ExpressionAttributeValues || {}, table = i.TableName === "flexmywork-contact" ? contact : list, key = i.Key && (i.Key.email ?? i.Key.id);
  if (name === "ScanCommand") {
    const all = [...list.values()];
    if (v[":p"]) return { Items: all.filter((r) => r.email.startsWith(v[":p"])) };
    if (v[":a"]) return { Items: all.filter((r) => r.status === "active" && r.topics?.has(v[":tp"]) && (!v[":sg"] || r.segments?.has(v[":sg"])) && (!v[":id"] || r.lastCampaign !== v[":id"])) };
    return { Items: all.filter((r) => r.status) };
  }
  if (name === "GetCommand") return { Item: table.get(key) };
  if (name === "DeleteCommand") { table.delete(key); return {}; }
  if (name === "UpdateCommand") {
    const have = table.get(key), c = i.ConditionExpression || "";
    if ((c === "attribute_exists(email)" && !have) || (c.includes("#st = :draft") && have?.state && have.state !== "draft")) throw Object.assign(new Error("no"), { name: "ConditionalCheckFailedException" });
    const item = have || (table === list ? { email: key } : { id: key });
    apply(item, i); table.set(key, item);
    return { Attributes: item };
  }
  throw new Error("unexpected " + name);
});
mock.method(SESv2Client.prototype, "send", async (cmd) => { if (cmd.constructor.name === "GetAccountCommand") return { SendQuota: { Max24HourSend: 100, SentLast24Hours: 0 } }; sent.push(cmd.input); return {}; });
mock.method(S3Client.prototype, "send", async (cmd) => { stored.push(cmd.input); return { Contents: [] }; });

const m = await import("../src/manage.mjs");
const out = async (p) => { const r = await p; return { status: r.statusCode, ...JSON.parse(r.body) }; };

test("the list as a table: edit, unsubscribe, delete", async () => {
  const all = await out(m.peopleList());
  assert.equal(all.people.length, 3, "counters are not people");
  assert.equal((await out(m.personWrite({ email: "#stats", status: "unsubscribed" }))).status, 400, "a counter cannot be edited");
  assert.equal((await out(m.personWrite({ email: "nobody@example.com", status: "active" }))).status, 400);
  assert.equal((await out(m.personWrite({ email: "ada@example.com", topics: ["product", "made-up"], segments: ["waitlist", "nope"] }))).status, 200);
  assert.deepEqual([...list.get("ada@example.com").topics], ["product"]);
  await out(m.personWrite({ email: "bob@example.com", status: "unsubscribed" }));
  assert.equal(list.get("bob@example.com").status, "unsubscribed");
  await out(m.personWrite({ email: "bob@example.com", status: "active" }));
  assert.equal((await out(m.personRemove({ email: "#stats" }))).status, 400);
  await out(m.personRemove({ email: "cy@example.com" }));
  assert.ok(!list.has("cy@example.com") && list.has("#stats"));
});

test("a newsletter: draft, preview, test to the owner, send once to the people who chose the topic", async () => {
  assert.equal((await out(m.campaignWrite({ subject: "" }))).status, 400);
  const draft = { subject: "We are open", heading: "It is open <b>", body: "Hello **all**.\n\n- one\n- two\n\n<script>x</script> [site](https://flexmywork.com) [bad](javascript:alert(1))", topic: "product", buttonLabel: "Open", buttonUrl: "http://not-https" };
  const made = await out(m.campaignWrite(draft));
  assert.deepEqual([made.status, made.audience], [200, 1], "only Ada chose product updates");
  const html = (await out(m.campaignPreview(draft))).html;
  assert.ok(html.includes("<strong") && html.includes("<li") && html.includes("&lt;script&gt;") && !html.includes("<script>x") && !html.includes("javascript:") && html.includes("It is open &lt;b&gt;"));
  await out(m.campaignTest({ id: made.id }, { email: "owner@example.com" }));
  assert.deepEqual(sent.at(-1).Destination.ToAddresses, ["owner@example.com"]);
  const before = sent.length;
  const first = await out(m.campaignSend({ id: made.id }));
  assert.deepEqual([first.done, first.sent, first.left], [true, 1, 0]);
  assert.deepEqual(sent.at(-1).Destination.ToAddresses, ["ada@example.com"]);
  assert.match(sent.at(-1).Content.Simple.Headers[0].Value, /unsubscribe\?e=ada%40example\.com&t=tok-ada/);
  await out(m.campaignSend({ id: made.id }));
  assert.equal(sent.length, before + 1, "nobody gets it twice");
  assert.equal((await out(m.campaignWrite({ ...draft, id: made.id }))).status, 400, "a sent one cannot be rewritten");
  assert.equal((await out(m.campaignRemove({ id: made.id }))).status, 400, "or deleted");
  assert.equal((await out(m.campaignList())).campaigns[0].state, "sent");
  list.set("#settings", { email: "#settings", emailsOff: true });
  const two = await out(m.campaignWrite({ subject: "Second one" }));
  assert.equal((await out(m.campaignSend({ id: two.id }))).status, 422, "the main switch stops a send");
  list.delete("#settings");
  assert.equal((await out(m.campaignRemove({ id: two.id }))).status, 200);
  assert.equal((await out(m.campaignSend({ id: "../../x" }))).status, 400);
});

test("a message can be answered, and the answer is kept with it", async () => {
  assert.equal((await out(m.messageReply({ id: "m1", text: "" }))).status, 400);
  assert.equal((await out(m.messageReply({ id: "#day#2026-12-24", text: "Hello" }))).status, 400);
  assert.equal((await out(m.messageReply({ id: "m1", text: "On 1 January." }))).status, 200);
  assert.deepEqual(sent.at(-1).Destination.ToAddresses, ["dee@example.com"]);
  assert.match(sent.at(-1).Content.Simple.Body.Text.Data, /On 1 January\.[\s\S]*> When does it open\?/);
  assert.deepEqual([contact.get("m1").status, contact.get("m1").replies.length], ["answered", 1]);
  assert.ok(sent.at(-1).Content.Simple.Body.Html.Data.includes("On 1 January."), "and it goes out designed too");
  const look = await out(m.messagePreview({ id: "m1", text: "**Soon**" }));
  assert.ok(/<strong[^>]*>Soon<\/strong>/.test(look.html) && look.html.includes("When does it open?"));
  const n = sent.length;
  assert.equal((await out(m.messagePreview({ id: "nope", text: "x" }))).status, 400);
  assert.equal(sent.length, n, "a look sends nothing");
  assert.equal((await out(m.messageReply({ id: "m1", text: "All set.", done: true }))).state, "done");
  assert.deepEqual([contact.get("m1").status, contact.get("m1").replies.length], ["done", 2], "send and mark done closes it");
});

test("the roadmap and changelog are cleaned before they are saved", async () => {
  assert.equal((await out(m.contentWrite({ roadmap: "x", changelog: [] }))).status, 400);
  const saved = await out(m.contentWrite({ roadmap: [{ title: "The work log", state: "building" }, { title: "The work log", state: "nonsense" }, { title: "" }], changelog: [{ title: "Old", date: "2026-12-01", points: ["a", ""] }, { title: "New", date: "2026-12-25", points: [] }] }));
  assert.deepEqual(saved.board.roadmap.map((c) => [c.id, c.state]), [["the-work-log", "building"], ["the-work-log-2", "planned"]]);
  assert.deepEqual(saved.board.changelog.map((s) => s.title), ["New", "Old"]);
  assert.equal((await out(m.contentRead())).board.roadmap.length, 2);
});

test("roadmap cards have a type, and a changelog entry being written stays out of what the site reads", async () => {
  const pic = "https://flexmywork.com/media/2026/12/shot-ab12cd.png";
  const saved = await out(m.contentWrite({ roadmap: [{ id: "work-log", title: "Log", type: "bug", state: "building" }, { title: "Old card", kind: "idea" }, { title: "Odd", type: "<x>" }],
    changelog: [{ title: "Shipped", date: "2026-12-20", tags: ["new", "nonsense", "new"], body: "## Faster\n\n- **Search** is quicker\n\n![A shot](" + pic + "#wide)\n*Caption*\n\n![no](https://evil.example/x.png)\n\n---".replace(/\\n/g, "\n") },
      { title: "Not yet", date: "2026-12-26", status: "draft", points: ["Soon"] }] }));
  assert.deepEqual(saved.board.roadmap.map((c) => [c.id, c.type, c.kind]), [["work-log", "bug", "fix"], ["old-card", "idea", "idea"], ["odd", "feature", "plan"]], "a vote stays with its id, and the site's first shape is kept");
  assert.deepEqual(saved.board.changelog.map((s) => [s.title, s.status]), [["Not yet", "draft"], ["Shipped", "published"]]);
  const stored = JSON.parse(list.get("#content").board);
  assert.deepEqual(stored.changelog.map((s) => s.title), ["Shipped"], "the public API only ever holds published entries");
  assert.ok(!list.get("#content").board.includes("Not yet"));
  const s = stored.changelog[0];
  assert.deepEqual([s.tags, s.pictures, s.status], [["new"], [{ url: pic, alt: "A shot" }], undefined], "pictures only from our library");
  assert.deepEqual(s.points, ["Faster", "Search is quicker", "Caption", "![no](https://evil.example/x.png)"].slice(0, 3).concat(s.points.slice(3)));
  assert.ok(!s.points.join(" ").includes(pic));
  assert.equal((await out(m.contentRead())).board.changelog.length, 2, "the console sees both");
});

test("pictures: only real picture types, named from your words, under media/", async () => {
  const data = Buffer.alloc(200, 1).toString("base64");
  assert.equal((await out(m.mediaUpload({ name: "x.svg", type: "image/svg+xml", data }))).status, 400);
  assert.equal((await out(m.mediaUpload({ name: "x.png", type: "image/png", data: "" }))).status, 400);
  const up = await out(m.mediaUpload({ name: "../Resume Builder Shot.PNG", type: "image/png", data }));
  assert.match(up.url, /^https:\/\/flexmywork\.com\/media\/\d{4}\/\d{2}\/resume-builder-shot-[a-f0-9]{6}\.png$/);
  assert.equal(stored.at(-1).ContentType, "image/png");
});

test("the words of each email can be changed, previewed and put back", async () => {
  const first = (await out(m.templateRead())).templates;
  assert.deepEqual(first.map((t) => t.id), ["welcome", "update", "reply"]);
  const field = (list, id, key) => list.find((t) => t.id === id).fields.find((f) => f.key === key).value;
  assert.match(field(first, "welcome", "subject"), /Welcome to Flexmywork/);
  assert.deepEqual(first[2].placeholders.map((p) => p.key), ["name", "answer", "date", "message"], "the reply says what it fills in");
  const preview = await out(m.templatePreview({ id: "welcome", values: { heading: "Hello <b>you</b>" } }));
  assert.ok(preview.html.includes("Hello &lt;b&gt;you&lt;/b&gt;"));
  assert.equal((await m.templatePreview({ id: "nope", values: {} })).statusCode, 400);
  const saved = (await out(m.templateWrite({ id: "welcome", values: { subject: "Welcome aboard", body: "One.\n\n> **Note:** Two <i>." } }))).templates;
  assert.deepEqual([saved[0].changed, field(saved, "welcome", "subject"), field(saved, "welcome", "body")], [true, "Welcome aboard", "One.\n\n> **Note:** Two <i>."]);
  assert.ok(saved[0].html.includes("One.") && saved[0].html.includes("on the list."), "what was left empty keeps the original words");
  assert.ok(saved[0].html.includes("Two &lt;i&gt;.") && !saved[0].html.includes("Two <i>"), "the words are written as text");
  assert.equal(saved[1].changed, false, "other emails are untouched");
  const reply = (await out(m.templateWrite({ id: "reply", values: { body: "Hello {name},\n\n{answer}\n\nBye" } }))).templates[2];
  assert.ok(reply.html.includes("Hello Sam,"));
  const other = await out(m.templatePreview({ id: "reply", values: { body: "Hello {name},\n\n{answer}" }, samples: { name: "<Ravi>" } }));
  assert.ok(other.html.includes("Hello &lt;Ravi,") && !other.html.includes("<Ravi"), "sample values are shown as text");
  const back = (await out(m.templateWrite({ id: "welcome", reset: true }))).templates;
  assert.deepEqual([back[0].changed, field(back, "welcome", "subject")], [false, field(first, "welcome", "subject")]);
  await out(m.templateWrite({ id: "reply", reset: true }));
});

test("a test of an email goes to the person signed in, and to nobody else", async () => {
  const before = sent.length;
  assert.equal((await out(m.templateTest({ id: "welcome", values: {} }, {}))).status, 400, "no address, no test");
  assert.equal((await out(m.templateTest({ id: "nope", values: {} }, { email: "owner@example.com" }))).status, 400);
  assert.equal(sent.length, before);
  assert.equal((await out(m.templateTest({ id: "reply", values: { subject: "Hi" }, to: "ada@example.com" }, { email: "owner@example.com" }))).status, 200);
  assert.equal(sent.length, before + 1);
  assert.deepEqual(sent.at(-1).Destination, { ToAddresses: ["owner@example.com"] }, "an address in the request is not used");
  assert.match(sent.at(-1).Content.Simple.Subject.Data, /^\[Test\] Hi/);
});

test("the answer to a message: what the visitor wrote can never become a link or a picture", () => {
  const mail = m.replyMail({}, { name: "<b>Dee</b>", answer: "On **1 January**.\n\n[**See the roadmap**](https://flexmywork.com/roadmap)", date: "2026-12-24", message: "Look ![x](https://evil.example/p.png) and [here](https://evil.example) <script>" });
  assert.ok(/<strong[^>]*>1 January<\/strong>/.test(mail.html) && mail.html.includes('href="https://flexmywork.com/roadmap"'), "the owner's own words keep their marks");
  assert.ok(!mail.html.includes("evil.example/p.png\"") && !mail.html.includes('href="https://evil.example"') && !mail.html.includes("<script>") && !mail.html.includes("<b>Dee"));
  assert.match(mail.text, /On 1 January\.[\s\S]*> Look/);
  assert.ok(m.replyMail({ body: "No answer here" }, { name: "Dee", answer: "Kept.", message: "x" }).text.includes("Kept."), "the answer is never left out");
});

