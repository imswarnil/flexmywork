// App usage, checked without AWS: the metrics service is replaced by a fake.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { CloudWatchClient } from "@aws-sdk/client-cloudwatch";

const today = new Date(Math.floor(Date.now() / 86400000) * 86400000), ago = (n) => new Date(today - n * 86400000);
const iso = (d) => d.toISOString().slice(0, 10);
let state = "data";
const asked = [];
mock.method(CloudWatchClient.prototype, "send", async (cmd) => {
  const i = cmd.input, name = cmd.constructor.name;
  asked.push({ name, ...i });
  if (name === "ListMetricsCommand") {
    if (state === "down") throw Object.assign(new Error("no"), { name: "AccessDenied" });
    if (state === "empty") return { Metrics: [] };
    if (!i.NextToken) return { NextToken: "2", Metrics: [{ Dimensions: [{ Name: "Route", Value: "entries" }] }, { Dimensions: [{ Name: "Route", Value: "search" }] }, { Dimensions: [{ Name: "Route", Value: "entries" }, { Name: "Person", Value: "someone" }] }] };
    return { Metrics: [{ Dimensions: [{ Name: "Route", Value: "mcp" }] }, { Dimensions: [{ Name: "Route", Value: "<script>" }] }, { Dimensions: [{ Name: "Other", Value: "x" }] }] };
  }
  if (name === "GetMetricDataCommand") {
    if (state === "empty") return { MetricDataResults: i.MetricDataQueries.map((q) => ({ Id: q.Id, Timestamps: [], Values: [] })) };
    return { MetricDataResults: i.MetricDataQueries.map((q) => {
      const m = q.MetricStat.Metric, route = m.Dimensions.find((d) => d.Name === "Route")?.Value;
      const v = m.MetricName === "SignInSuccesses" ? [4, 6] : m.MetricName === "ActivePeople" ? [2, 3] : m.MetricName === "FirstStep" ? [m.Dimensions[0].Value === "entry" ? 3 : 0, 1] : route === "entries" ? [30, 12] : route === "search" ? [5, 0] : [1, 1];
      return { Id: q.Id, Timestamps: [ago(2), ago(0)], Values: v };
    }) };
  }
  throw new Error("unexpected " + name);
});
const { appUsage } = await import("../src/appusage.mjs");
const read = (res) => ({ status: res.statusCode, text: res.body, ...JSON.parse(res.body) });
const sum = (list) => list.reduce((a, x) => a + x.n, 0);

test("sign-ins, people active and calls per feature, a number for each of thirty days", async () => {
  const d = read(await appUsage());
  assert.deepEqual([d.status, d.days, d.signins.length, d.active.length], [200, 30, 30, 30]);
  assert.deepEqual([sum(d.signins), sum(d.active)], [10, 5]);
  assert.deepEqual([d.signins.at(-1), d.signins.at(-3), d.signins.at(-2)], [{ day: iso(ago(0)), n: 6 }, { day: iso(ago(2)), n: 4 }, { day: iso(ago(1)), n: 0 }]);
  assert.deepEqual(d.features.map((f) => [f.route, sum(f.perDay)]), [["entries", 42], ["mcp", 2], ["search", 5]]);
  assert.deepEqual(d.steps.map((s) => [s.step, s.n]), [["entry", 4], ["again", 1], ["resume-in", 1], ["resume", 1], ["job", 1], ["website", 1]]);
  assert.ok(!d.text.includes("someone") && !d.text.includes("script"), "a series about a person, or with a strange name, is left out");
});

test("it asks for the app's own sign-ins and for sums per day, nothing wider", async () => {
  const queries = asked.filter((a) => a.name === "GetMetricDataCommand").flatMap((a) => a.MetricDataQueries);
  const signin = queries.find((q) => q.MetricStat.Metric.MetricName === "SignInSuccesses").MetricStat;
  assert.deepEqual([signin.Metric.Namespace, signin.Stat, signin.Period], ["AWS/Cognito", "Sum", 86400]);
  assert.deepEqual(signin.Metric.Dimensions, [{ Name: "UserPool", Value: "ap-south-1_UdlcFcDxy" }, { Name: "UserPoolClient", Value: "7anptoo7senphlgv70ihs3a2a8" }]);
  assert.ok(queries.filter((q) => q.MetricStat.Metric.Namespace === "Flexmywork/App").every((q) => ["Calls", "ActivePeople", "FirstStep"].includes(q.MetricStat.Metric.MetricName) && q.MetricStat.Metric.Dimensions.every((x) => ["Route", "Step"].includes(x.Name))));
  assert.ok(asked.filter((a) => a.name === "ListMetricsCommand").every((a) => a.Namespace === "Flexmywork/App" && a.MetricName === "Calls"));
});

test("nothing written yet gives zeros and no features; a part that fails gives null and the rest still loads", async () => {
  state = "empty";
  const none = read(await appUsage());
  assert.deepEqual([sum(none.signins), sum(none.active), none.features], [0, 0, []]);
  state = "down";
  const half = read(await appUsage());
  assert.deepEqual([half.status, half.active, half.features, sum(half.signins)], [200, null, null, 10]);
});
