// What a project changed, in figures its person wrote: "Page load, from 4.1 s to 1.2 s". Nothing here works one out or fills one in.
// It says a result in one line, and finds the entries that already hold a figure, for the person to look at. Pure; the app uses the same file.

/** "Page load: 4.1 s to 1.2 s", or "Tables moved: 212". */
export const resultLine = (r) => `${r.label}: ${r.value || [r.before, r.after].filter(Boolean).join(" to ")}`;

const FIGURE = new RegExp(["\\d[\\d.,]*\\s?(?:%|percent|x\\b|times\\b)", "[$€£₹]\\s?\\d", "\\b(?:from|to|by|under|over|down to|up to)\\s+[$€£₹]?\\d",
  "\\d[\\d.,]*\\s?(?:ms|s|sec|seconds?|mins?|minutes?|hours?|days?|weeks?|k|m|million|thousand|lakhs?|crores?)\\b",
  "\\d[\\d.,]*\\s+(?:[a-z]+\\s+)?(?:people|users|customers|clients|patients|students|teams?|orders|tickets|requests|errors|tests|rows|tables|stores|sites)\\b"].join("|"), "i");
/** True when the text holds a figure that says how much, how long or how many. A version, a year or a date alone is none. */
export const holdsFigure = (text) => typeof text === "string" && FIGURE.test(text);
