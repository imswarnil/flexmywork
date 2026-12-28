// What makes a suggestion sound like the person and hold nothing they did not say. Pure rules, no model:
//   voiceOf    how they write, from their own entries
//   plainer    takes out dashes and the words machines like, unless the person uses them too
//   noGuess    cuts "by doing this" when nobody said that is how it was done
//   madeUp     finds a figure or a name in a suggestion that is not in what it was made from
const words = (t) => t.toLowerCase().match(/[\p{L}\p{M}\p{N}']+/gu) || [];

/** Words that machines reach for, and what people say. Only where the plain word fits in the same place. */
const PLAIN = {
  leverage: "use", leveraged: "used", leverages: "uses", leveraging: "using", utilize: "use", utilized: "used", utilizes: "uses", utilizing: "using", utilise: "use", utilised: "used", utilising: "using",
  spearheaded: "led", spearheading: "leading", spearhead: "lead", facilitated: "helped with", facilitating: "helping with", streamlined: "simplified", streamlining: "simplifying", streamline: "simplify",
  orchestrated: "ran", orchestrating: "running", endeavored: "tried", endeavoured: "tried", commenced: "started", showcased: "showed", showcasing: "showing", showcase: "show", showcases: "shows",
  bolstered: "strengthened", bolstering: "strengthening", garnered: "got", underscored: "showed", underscores: "shows", elevated: "raised", elevating: "raising", fostered: "built", fostering: "building",
  pivotal: "key", crucial: "important", robust: "solid", comprehensive: "full", seamless: "smooth", seamlessly: "smoothly", meticulous: "careful", meticulously: "carefully", intricate: "complex", myriad: "many",
  "cutting-edge": "new", "state-of-the-art": "new", "delved into": "looked into", "delve into": "look into", "delving into": "looking into", "in order to": "to", "as well as": "and", "a wide range of": "many", "a testament to": "proof of",
};
/** Words with no plain twin: a suggestion is asked not to use them. */
const NEVER = ["passionate", "results-driven", "dynamic", "synergy", "game-changing", "holistic", "transformative", "landscape", "tapestry", "realm", "journey", "proven track record", "at scale", "end-to-end", "ensuring", "driving", "empowering", "unlock"];
export const AVOID = [...Object.keys(PLAIN).filter((w) => !/ed$|es$|ing$|ly$/.test(w)), ...NEVER];
const literal = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const FIND = new RegExp(`(?<![\\p{L}\\p{N}-])(?:${Object.keys(PLAIN).sort((a, b) => b.length - a.length).map(literal).join("|")})(?![\\p{L}\\p{N}-])`, "giu");

/** The same text without dashes used as commas and without the words above. `own` is what the person wrote: a word of theirs stays. */
export function plainer(text, own = "") {
  const theirs = own.toLowerCase(), dashes = /[—–]|\s--?\s|--/.test(own);
  let out = text.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\u00a0/g, " ");
  if (!dashes) out = out.replace(/(\p{N})\s*[–—]\s*(?=\p{N})/gu, "$1 to ").replace(/[ \t]*(?:—|–|--+)[ \t]*/g, ", ").replace(/[ \t]+-[ \t]+/g, ", ");
  out = out.replace(FIND, (w) => { const to = PLAIN[w.toLowerCase()]; return theirs.includes(w.toLowerCase()) ? w : /^\p{Lu}/u.test(w) ? to[0].toUpperCase() + to.slice(1) : to; });
  if (!own.includes("!")) out = out.replace(/!+/g, ".");
  return out.replace(/,\s*,/g, ",").replace(/,\s*([.;:])/g, "$1").replace(/^[,\s]+/, "").replace(/[ \t]{2,}/g, " ").trim();
}

const NUMBER = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, twenty: 20, thirty: 30, fifty: 50, hundred: 100, thousand: 1000, million: 1000000 };
const SIZES = ["half", "halved", "double", "doubled", "triple", "tripled", "dozen", "dozens", "hundreds", "thousands", "millions"];
const figures = (t) => new Set([...(t.match(/\p{Nd}+(?:[.,]\p{Nd}+)*/gu) || []).map((n) => n.replace(/,/g, "").replace(/^0+(?=\d)/, "")), ...words(t).filter((w) => Object.hasOwn(NUMBER, w)).map((w) => String(NUMBER[w]))]);
// a capital that does not simply start a sentence or a line
const NAME = /(?<=[\p{L}\p{N},;:)"'/&-][ \t]*)\p{Lu}[\p{L}\p{M}\p{N}+#.&-]*/gu;
const MIXED = /(?<![\p{L}\p{N}])(?=[\p{L}\p{N}+#.-]*(?:\p{Ll}\p{Lu}|\p{Lu}{2}|\p{L}\p{Nd}|[+#]))[\p{L}][\p{L}\p{N}+#.-]*/gu;
const bare = (w) => w.toLowerCase().replace(/[.-]+$/, "").replace(/'s$/, "");
export const namesIn = (t) => new Set([...(t.match(NAME) || []), ...(t.match(MIXED) || [])].map(bare).filter((w) => w.length > 1));

/**
 * What a text says that `source` does not: figures, amounts and names. "" when there is none. `foreign` is a text whose
 * names must not slip in either (the job somebody applies to: what it asks for is not what they did).
 */
export function madeUp(text, source, foreign = "") {
  const had = figures(source), low = source.toLowerCase(), said = new Set(words(source));
  for (const n of figures(text)) if (!had.has(n)) return n;
  for (const w of words(text)) if (SIZES.includes(w) && !said.has(w)) return w;
  for (const n of namesIn(text)) if (!low.includes(n)) return n;
  if (foreign) { const theirs = namesIn(foreign); for (const w of words(text)) if (w.length > 1 && theirs.has(w) && !low.includes(w)) return w; }
  return "";
}

/**
 * Takes out how something was done when the source does not say it: "3 s to 1 s by optimizing the queries", from an entry that
 * only says there were too many queries. The verb has to be one of the source's, in any form; the clause goes up to the next stop.
 */
export function noGuess(text, source) {
  const said = words(source);
  return text.replace(/,?\s+(?:by|through|via)\s+(?:\p{L}+ly\s+)?(\p{L}{2,}ing)\b(?:[^.,;:!?\n]|[.,](?=\p{N}))*/giu, (all, verb) => {
    const stem = verb.toLowerCase().slice(0, -3).slice(0, 4);
    return /^(morn|even|noth|everyth|someth|anyth|spr)ing$/i.test(verb) || said.some((w) => w.startsWith(stem)) ? all : "";
  });
}

/** How a person writes: three short entries of their own to go by, and what can be counted. Newest first in, already without hidden names. */
export function voiceOf(texts) {
  const list = texts.map((t) => t.replace(/\s+/g, " ").trim()).filter((t) => t.length >= 25);
  if (list.length < 3) return "";
  const sentences = list.flatMap((t) => t.split(/(?<=[.!?])\s+/)), long = Math.round(sentences.reduce((n, s) => n + words(s).length, 0) / sentences.length);
  const share = (re) => list.filter((t) => re.test(t)).length / list.length;
  const facts = [`about ${long} words in a sentence`, share(/\b(I|my|I'm|I've)\b/) > 0.5 ? "says I" : share(/^(we|our)\b|\bwe\b/i) > 0.5 ? "says we" : "leaves out I", share(/[.!?]$/) < 0.4 ? "often no full stop at the end" : ""].filter(Boolean);
  const size = (t) => Math.abs(t.length - 120), picks = [...list.slice(0, 20)].filter((t) => t.length <= 260).sort((a, b) => size(a) - size(b)).slice(0, 3);
  return `${facts.join(", ")}.\n${picks.map((t) => `- ${t}`).join("\n")}`;
}
/** Is this as good as what was there? Then there is nothing to suggest. */
export const sameWords = (a, b) => words(a).join(" ") === words(b).join(" ");
