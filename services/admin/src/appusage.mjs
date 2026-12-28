// App usage: how much the app is used, as numbers per day. Nothing here is about any one person.
// Sign-ins come from the sign-in service's own counter. Feature use comes from the numbers the app API
// writes: `Calls` per route, and `ActivePeople` (one count for each person on the first call of their day).
// The token and group are checked in handler.mjs before this runs.
import { CloudWatchClient, GetMetricDataCommand, ListMetricsCommand } from "@aws-sdk/client-cloudwatch";
import { APP_CLIENT } from "../../api/src/token.mjs";

const POOL = process.env.POOL_ID || "ap-south-1_UdlcFcDxy";
const CLIENT = process.env.APP_CLIENT_ID || APP_CLIENT;
const NS = "Flexmywork/App";
/** The first steps of a person, in the order they are shown (services/app/src/usage.mjs, STEPS). Each counts once in a person's life. */
const STEPS = ["entry", "again", "resume-in", "resume", "job", "website"];
const RANGES = [7, 14, 30, 90], MAX_ROUTES = 40, ROUTE_RE = /^[A-Za-z0-9][A-Za-z0-9._:\/-]{0,59}$/;

const watch = new CloudWatchClient({});
const json = (statusCode, obj) => ({ statusCode, headers: { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" }, body: JSON.stringify(obj) });
const day = (ms) => new Date(ms).toISOString().slice(0, 10);
const soft = async (name, fn) => { try { return await fn(); } catch (err) { console.error(`${name} error`, err?.name || "error"); return null; } };
const stat = (id, ns, name, dims) => ({ Id: id, ReturnData: true, MetricStat: { Period: 86400, Stat: "Sum", Metric: { Namespace: ns, MetricName: name, Dimensions: Object.entries(dims).map(([Name, Value]) => ({ Name, Value })) } } });

// the routes the app has written a number for. Only a series with the one dimension `Route` counts.
async function routes() {
  const found = new Set();
  let token, pages = 0;
  do {
    const out = await watch.send(new ListMetricsCommand({ Namespace: NS, MetricName: "Calls", NextToken: token }));
    for (const m of out.Metrics || []) { const d = m.Dimensions || []; if (d.length === 1 && d[0].Name === "Route" && ROUTE_RE.test(d[0].Value || "")) found.add(d[0].Value); }
    token = out.NextToken;
  } while (token && ++pages < 5 && found.size < MAX_ROUTES);
  return [...found].sort().slice(0, MAX_ROUTES);
}

/** `days` (7, 14, 30 or 90; 30 when not given) is how far back to look. */
export async function appUsage(q) {
  const DAYS = RANGES.includes(Number(q?.days)) ? Number(q.days) : 30;
  const end = new Date(Math.ceil(Date.now() / 86400000) * 86400000), start = new Date(end - DAYS * 86400000);
  const dates = Array.from({ length: DAYS }, (_, i) => day(start.getTime() + i * 86400000));
  // every day gets a number, so a quiet day shows as nothing and the three charts line up
  const read = async (queries) => {
    const by = {};
    let token;
    do {
      const out = await watch.send(new GetMetricDataCommand({ StartTime: start, EndTime: end, ScanBy: "TimestampAscending", MetricDataQueries: queries, NextToken: token }));
      for (const r of out.MetricDataResults || []) { const m = (by[r.Id] ||= {}); (r.Timestamps || []).forEach((t, i) => { const d = day(new Date(t).getTime()); m[d] = (m[d] || 0) + (r.Values?.[i] || 0); }); }
      token = out.NextToken;
    } while (token);
    return (id) => dates.map((d) => ({ day: d, n: by[id]?.[d] || 0 }));
  };
  const [signins, app] = await Promise.all([
    soft("sign-in metrics", async () => (await read([stat("signins", "AWS/Cognito", "SignInSuccesses", { UserPool: POOL, UserPoolClient: CLIENT })]))("signins")),
    soft("app metrics", async () => {
      const list = await routes();
      const of = await read([stat("active", NS, "ActivePeople", {}), ...list.map((r, i) => stat(`r${i}`, NS, "Calls", { Route: r })), ...STEPS.map((s, i) => stat(`s${i}`, NS, "FirstStep", { Step: s }))]);
      return { steps: STEPS.map((step, i) => ({ step, n: of(`s${i}`).reduce((a, x) => a + x.n, 0) })), active: of("active"), features: list.map((route, i) => ({ route, perDay: of(`r${i}`) })) };
    }),
  ]);
  return json(200, { ok: true, days: DAYS, signins, active: app && app.active, features: app && app.features, steps: app && app.steps });
}
