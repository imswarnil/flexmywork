// Which features are used, with nothing personal: CloudWatch reads these lines from the function's log
// (embedded metric format) and turns them into numbers. A line holds a route name and a count, never an
// id and never any text.
import { bump, get, put, today } from "./store.mjs";

const line = (dimensions, name, values, amount = 1, unit = "Count") => console.log(JSON.stringify({
  _aws: { Timestamp: Date.now(), CloudWatchMetrics: [{ Namespace: "Flexmywork/App", Dimensions: [dimensions], Metrics: [{ Name: name, Unit: unit }] }] },
  ...values, [name]: amount,
}));

/** One successful call of a route. */
export const called = (route) => line(["Route"], "Calls", { Route: route });

/** One more of something that is not a route: a file made ready (by its kind), a question that found nothing. `by` holds fixed words only. */
export const measure = (name, by = {}, amount = 1, unit = "Count") => line(Object.keys(by), name, by, amount, unit);

const seen = new Map();   // person -> the day we last counted them, while this function stays warm
/** Counts a person once per UTC day. The first call of the day is known by a row of their own that deletes itself. */
export async function active(db, sub) {
  const day = today();
  if (seen.get(sub) === day) return;
  try {
    if (seen.size >= 5000) seen.clear();
    seen.set(sub, day);
    if (await bump(db, sub, "seen", 1)) line([], "ActivePeople", {});
  } catch (err) {
    console.error("usage error", err?.name || "error");
  }
}

// The first steps that show whether the app is of use to someone: which route is which step. Each is counted once in a person's
// life. What is sent is the name of the step and a 1, never who. That it was counted is a small row in their own space.
const STEP = { entry: "entry", "import-save": "resume-in", "resume-doc": "resume", job: "job", "alert-save": "job", "site-publish": "website" };
export const STEPS = ["entry", "again", "resume-in", "resume", "job", "website"];
const taken = new Set();
/** True the first time only. */
async function claim(db, sub, name) {
  try { await put(db, sub, `FIRST#${name}`, { day: today() }, { fresh: true }); } catch (err) { if (err?.name === "ConditionalCheckFailedException") return false; throw err; }
  measure("FirstStep", { Step: name });
  return true;
}
/** Called after a write that worked. Counting never stands in the way of the write. */
export async function firstStep(db, sub, route) {
  const name = Object.hasOwn(STEP, route) ? STEP[route] : "", key = `${sub} ${name} ${name === "entry" ? today() : ""}`;
  if (!name || taken.has(key)) return;
  try {
    // an entry on a later day than the first: they came back
    if (!(await claim(db, sub, name)) && name === "entry" && (await get(db, sub, "FIRST#entry"))?.day < today()) await claim(db, sub, "again");
    if (taken.size >= 20000) taken.clear();
    taken.add(key);
  } catch (err) { console.error("usage error", err?.name || "error"); }
}
