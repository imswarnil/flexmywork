// Which features are used, with nothing personal: CloudWatch reads these lines from the function's log
// (embedded metric format) and turns them into numbers. A line holds a route name and a count, never an
// id and never any text.
import { bump } from "./store.mjs";
import { today } from "./store.mjs";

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
