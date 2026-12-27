// The words of a text that say what the work is, and the questions nearly every interview has. No imports, so the app reads
// a guest's things the same way.

/** Asked whatever the job is. The ids are the ones a note may be kept under (check.mjs). */
export const COMMON = [
  { id: "about:self", question: "Tell me about yourself." },
  { id: "about:why", question: "Why do you want this job?" },
  { id: "about:wrong", question: "Tell me about something that went wrong, and what you did next." },
  { id: "about:leave", question: "Why are you leaving where you are now?" },
];

// words that say nothing about what the work is
const FILLER = new Set(("a an and the of for in at to with or on as by from into our your you we us is are be will have has had can able that this these those their it its not no " +
  "experience experienced years year strong good great excellent ability abilities knowledge understanding skills skill proven track record working work works plus must should " +
  "including such etc other others using use used well within across role team teams minimum least preferred required requirement requirements familiarity familiar proficiency " +
  "proficient solid deep hands demonstrated highly related relevant new all any more than who what when which while").split(" "));
const stem = (w) => { const s = w.replace(/(?:ing|ed|es|s)$/, ""); return s.length >= 4 ? s : w; };
export const mainWords = (text) => [...new Set((String(text).toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}+#.-]*/gu) || []).map((w) => w.replace(/[.-]+$/, "")).filter((w) => w.length > 2 && !FILLER.has(w)).map(stem))];
