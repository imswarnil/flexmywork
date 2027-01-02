// Ideas for a project, picked from the fixed list below by plain rules: which of these fits what the person logs, what they are
// learning, what their saved jobs ask for, the industries they know and the role they want. Every idea says why it is there, and
// every reason names something of their own. No model is asked and nothing here says otherwise. Pure, so that the app runs the same
// file for a guest; reading a person's rows is in ideas.mjs, which is also where a model can come in later.
import { iconFor } from "./icons.mjs";
import { industryOf } from "./industries.mjs";

// id, name, what it is, kind, the skills it uses, the industries it fits (none: any), words of a role it fits, and its first cards.
const make = (id, name, about, kind, skills, industries, roles, cards) => ({ id, name, about, kind, skills, industries, roles, cards });
export const TEMPLATES = [
  make("status-page", "A status page for things you rely on", "Checks a few addresses on a schedule and shows on one page what is up and what was down.", "open-source",
    ["Go", "Node.js", "Python", "Docker", "Observability"], ["Software", "Telecom"], /backend|platform|devops|sre|reliability|software engineer/i,
    ["Write down what should be checked and how often", "Sketch the page on paper", "Check one address and keep the result", "Show the last 30 days on a page", "Send an alert when something goes down", "Write a short guide so someone else can run it"]),
  make("api-with-limits", "A small public API done properly", "One useful set of data behind an API with keys, rate limits, clear errors and docs.", "side",
    ["REST", "Node.js", "Java", "Python", "PostgreSQL", "Backend APIs", "System design"], [], /backend|api|full.?stack|software engineer|staff|platform/i,
    ["Pick the data and who would use it", "Write the docs before the code", "Build the first two calls", "Add keys and rate limits", "Measure it under load and write down the numbers", "Publish it with one worked example"]),
  make("cluster-lab", "Run one small app the way a large team would", "Take an app you already have and deploy it to a cluster with health checks, limits and a way back.", "study",
    ["Kubernetes", "Docker", "Terraform", "AWS", "CI/CD", "Helm"], [], /platform|devops|cloud|sre|infrastructure|staff/i,
    ["Pick a small app and draw what it needs", "Put it in a container", "Run it on a local cluster", "Add health checks and limits", "Break it on purpose and write down what happened", "Write a runbook with a way back"]),
  make("trace-it", "Follow one request from end to end", "Add traces and a dashboard to a small service, find its slowest step and make it faster.", "study",
    ["Observability", "OpenTelemetry", "Grafana", "Prometheus", "Performance"], [], /backend|platform|sre|reliability|performance/i,
    ["Choose one request that matters", "Write down how long you think each step takes", "Add traces to every step", "Build one dashboard", "Fix the slowest step", "Write up the before and after"]),
  make("component-library", "A small component library with real docs", "Eight components people can use from the keyboard, with tests and a page that shows each one.", "open-source",
    ["React", "TypeScript", "Vue", "CSS", "Accessibility", "Design systems", "Testing"], [], /front.?end|ui|web|design/i,
    ["List the eight components and why those", "Agree on colours, sizes and spacing", "Build the button and the field first", "Test each one with a keyboard and a screen reader", "Make a page that shows them all", "Use it in one real screen"]),
  make("offline-app", "An app that works with no signal", "One everyday job, like a checklist or a visit report, that saves on the phone and syncs later.", "side",
    ["React Native", "Flutter", "Swift", "Kotlin", "SQLite", "Mobile"], ["Logistics", "Healthcare", "Agriculture", "Energy"], /mobile|ios|android|app developer/i,
    ["Talk to one person who works where there is no signal", "Draw the three screens it needs", "Save everything on the phone first", "Sync when the signal is back", "Decide what happens when two people change one thing", "Let that person use it for a week"]),
  make("open-data-report", "A report on open data in your field", "Take a public set of data, clean it, answer three questions with it and say how sure you are.", "study",
    ["SQL", "Python", "Excel", "Power BI", "Tableau", "Data analysis", "Statistics", "R"], [], /data|analyst|analytics|research|science/i,
    ["Find a public set of data you are allowed to use", "Write the three questions first", "Clean the data and note every change", "Answer each question with one chart", "Write down what the data cannot say", "Share the report and ask one person to check it"]),
  make("data-pipeline", "A daily pipeline with checks", "Collects one open source of data each day, checks it, and says so when a day looks wrong.", "side",
    ["Python", "SQL", "Airflow", "Spark", "dbt", "PostgreSQL", "Data engineering"], [], /data engineer|data|analytics/i,
    ["Pick the source and read its terms", "Draw where the data goes", "Load one day by hand", "Run it every day by itself", "Add checks for missing and odd days", "Write what to do when it fails"]),
  make("small-model", "A small model with an honest test", "Predict one simple thing from open data, compare it with a plain rule and write down where it is wrong.", "study",
    ["Machine learning", "Python", "Pandas", "PyTorch", "TensorFlow", "Statistics"], [], /machine learning|data scien|ml|ai\b/i,
    ["Choose one thing worth predicting", "Write the plain rule it must beat", "Set the test data aside first", "Train the simplest model that could work", "Look at 20 wrong answers by hand", "Write up what it is good and bad at"]),
  make("ledger", "A ledger that never loses a cent", "Accounts and transfers kept twice over, safe to repeat, with a check that the totals always match.", "study",
    ["PostgreSQL", "SQL", "Java", "Node.js", "Backend APIs", "Testing", "System design"], ["Banking and finance", "Insurance"], /backend|payments|fintech|software engineer/i,
    ["Read how double entry works", "Design the tables on paper", "Make a transfer that is safe to repeat", "Write a check that every total matches", "Run many transfers at once and check again", "Write down the choices you made"]),
  make("stock-count", "Stock that tells you before it runs out", "A small tool that counts what is left, learns nothing fancy, and says what to order this week.", "side",
    ["SQL", "Excel", "Python", "React", "Data analysis", "Inventory", "Supply chain"], ["Retail", "Consumer goods", "Logistics", "Manufacturing"], /supply|operations|inventory|planner|buyer/i,
    ["Ask a small shop how they know what to order", "List what must be counted", "Make the first version in a spreadsheet", "Add the point at which to order again", "Try it on four weeks of made-up sales", "Compare it with what the shop does now"]),
  make("route-planner", "Fewer kilometres for the same drops", "Plans the order of a day's deliveries on open map data and shows how much shorter it is.", "side",
    ["Python", "Go", "Maps", "Algorithms", "Performance", "React"], ["Logistics", "Retail", "Travel", "Automotive"], /logistics|operations|backend|software engineer/i,
    ["Make a day of 30 invented drops", "Measure the plain order first", "Try the simplest better order", "Add time windows", "Show the route on a map", "Write how much it saved and when it does not"]),
  make("appointment-reminders", "Fewer missed appointments", "Bookings with reminders and an easy way to move one, tried out with invented patients only.", "side",
    ["Node.js", "React", "Python", "Backend APIs", "Product management", "Privacy"], ["Healthcare", "Education", "Public sector"], /health|product|full.?stack|software engineer/i,
    ["List why people miss appointments", "Draw the reminder and what it says", "Use invented people only, never real records", "Send a reminder with one way to move the time", "Write what data you keep and for how long", "Ask someone at a clinic what is missing"]),
  make("trial-finder", "Medicine information in plain words", "Takes public leaflets or trial summaries and lays them out so that anyone can find the part they need.", "side",
    ["Python", "Technical writing", "Search", "Research", "Regulatory affairs", "UX research"], ["Pharma", "Healthcare"], /medical|regulatory|clinical|pharma|writer/i,
    ["Choose ten public leaflets", "Mark the parts people look for", "Set the rule that no advice is ever given", "Build one clear page for one leaflet", "Test it with three people who are not experts", "Write what you changed after watching them"]),
  make("lesson-kit", "A lesson others can teach", "One topic you know, as a 45-minute lesson with notes, an exercise and a way to see if it worked.", "study",
    ["Teaching", "Mentoring", "Training", "Public speaking", "Technical writing", "Communication", "Presentation"], ["Education", "Non-profit"], /teach|train|lead|manager|coach|staff|learning/i,
    ["Pick one topic and who it is for", "Write what they can do at the end", "Plan the 45 minutes", "Make the exercise", "Teach it once to two people", "Change it and hand it to someone else to teach"]),
  make("process-map", "One slow process, mapped and made shorter", "Follow one thing people wait for, time every step, and take out the ones that add nothing.", "work",
    ["Process improvement", "Project management", "Operations", "Lean", "Six Sigma", "Excel", "Business analysis", "Stakeholder management"], ["Manufacturing", "Public sector", "Insurance", "Banking and finance", "Healthcare"], /operations|process|project|program|analyst|manager/i,
    ["Pick a process people complain about", "Follow it once from start to end", "Time every step, waiting included", "Draw it on one page", "Try it with one step taken out", "Write the time before and after"]),
  make("market-study", "A market study of one shelf", "Compare every product on one shelf or one page: price, size, claims and gaps, with what you would launch.", "study",
    ["Market research", "Marketing", "Research", "Excel", "Brand management", "Product management", "Sales", "Pricing"], ["Consumer goods", "Retail", "Pharma", "Travel"], /market|brand|product|category|sales|consumer/i,
    ["Choose the shelf and why it matters", "List every product with price and size", "Group the claims they make", "Ask five buyers how they choose", "Find the gap nobody fills", "Write a one-page launch idea"]),
  make("budget-model", "A budget model someone else can use", "A spreadsheet for one real decision, with the assumptions in one place and three cases to compare.", "study",
    ["Excel", "Financial modelling", "Accounting", "Finance", "Budgeting", "Forecasting", "Financial analysis"], ["Banking and finance", "Real estate", "Energy", "Non-profit"], /financ|account|analyst|controller|consult/i,
    ["Choose the decision it is for", "List every assumption with where it comes from", "Build the plain case", "Add a good and a bad case", "Find the one number that matters most", "Give it to someone and watch them use it"]),
  make("claims-triage", "Sort incoming requests by what is urgent", "A clear set of rules that puts claims or tickets in the right order, tested on invented ones.", "side",
    ["Customer support", "Python", "SQL", "Business analysis", "Operations", "Risk"], ["Insurance", "Telecom", "Public sector", "Banking and finance"], /support|claims|service|operations|analyst/i,
    ["Write down what makes one urgent", "Make 50 invented requests", "Sort them by hand first", "Turn the rules into a table or a script", "Compare it with your own order", "Write which ones a person must always see"]),
  make("energy-diary", "Where the power goes in one building", "Read a meter for a month, find what uses power at night and say what one change would save.", "study",
    ["Data analysis", "Python", "Excel", "IoT", "Electrical engineering", "Sustainability"], ["Energy", "Real estate", "Manufacturing"], /energy|sustainab|facilit|engineer/i,
    ["Choose a building you may measure", "Read the meter at the same times for a week", "Draw one day hour by hour", "Find what runs when nobody is there", "Change one thing and measure again", "Write what it would save in a year"]),
  make("crop-weather", "Field notes that remember the weather", "A diary for a field or a garden that keeps the weather beside each note, to compare seasons.", "side",
    ["Python", "React Native", "Data analysis", "Research"], ["Agriculture"], /agri|field|research|mobile/i,
    ["Ask one grower what they write down", "List the five things worth keeping", "Get the weather from an open source", "Make adding a note take ten seconds", "Show this week beside last year", "Use it for one season"]),
  make("service-diary", "A service history for any car", "Keeps what was done to a car and when, and says what is due next.", "side",
    ["React", "Mobile", "Product management", "SQL"], ["Automotive"], /automotive|product|mobile|full.?stack/i,
    ["Collect what a service book holds", "Draw the page for one car", "Add a service with its date and distance", "Say what is due next and why", "Let someone hand it over with the car", "Try it with three owners"]),
  make("story-numbers", "What people read, and why", "Look at 50 public articles or videos in one niche, group what does well and test one idea yourself.", "study",
    ["Content writing", "SEO", "Copywriting", "Marketing", "Social media", "Video editing", "Research"], ["Media", "Travel", "Consumer goods"], /content|editor|writer|market|social|media/i,
    ["Choose the niche and the 50 pieces", "Note the title, length and form of each", "Group what does well", "Write down one idea to test", "Publish two versions of your own", "Write what you learned from the difference"]),
  make("usability-round", "Watch five people use something", "Pick a site people struggle with, watch five of them try one task, and redesign that one screen.", "study",
    ["Figma", "UX research", "UX design", "UI design", "Design systems", "User research", "Prototyping"], ["Public sector", "Travel", "Banking and finance", "Healthcare"], /design|ux|ui|product|research/i,
    ["Choose the site and the one task", "Write what you will ask, and what you will not", "Watch five people, one at a time", "Mark where each of them stopped", "Redesign that one screen", "Test the new one with two more people"]),
  make("volunteer-rota", "A rota volunteers fill in themselves", "Shifts anyone can take or swap, with a reminder the day before and no phone calls.", "side",
    ["React", "Node.js", "Project management", "Leadership", "Communication", "Excel"], ["Non-profit", "Education", "Healthcare"], /volunteer|coordinator|manager|lead|full.?stack/i,
    ["Ask a coordinator how it works today", "List the rules for a fair rota", "Make the first one in a shared sheet", "Let people swap without asking", "Remind them the day before", "Use it for one real event"]),
  make("test-suite", "Tests for a project that has none", "Find an open-source project you use, cover its riskiest part with tests and send them in.", "open-source",
    ["Testing", "Test automation", "Playwright", "Selenium", "Cypress", "JavaScript", "Java", "Open source"], [], /test|qa|quality|software engineer|sdet/i,
    ["Choose a project that welcomes help", "Read its guide for contributors", "List what would hurt most if it broke", "Write three tests for that", "Send the first one and listen", "Write what you learned from the review"]),
  make("threat-model", "A threat model for something you built", "Draw what one of your own systems holds, who might want it, and fix the first three weak spots.", "study",
    ["Security", "Cybersecurity", "OAuth", "AWS", "Networking", "Linux"], ["Banking and finance", "Healthcare", "Public sector"], /security|platform|cloud|architect/i,
    ["Choose a system that is yours to test", "Draw what it holds and where it goes", "List who might want in and how", "Rank them by harm", "Fix the first three", "Write what is still open and why"]),
];

const plain = (s) => s.trim().toLowerCase().replace(/\s+/g, " ");
/** "Postgres" and "PostgreSQL" are one skill, however each is written. */
const key = (name) => iconFor(name) || plain(name);
const times = (n) => (n === 1 ? "one entry" : `${n} entries`);

/**
 * `shown`: skills with how many entries show each (0: only on the skills list). `missing`: skills their saved jobs ask for and
 * their log does not show, with the jobs. `learning`: names from Upskill. `industries`: `{ name, from }`, where `from` is the company, or
 * "" when they said it interests them. `skip`: ids they hid or started. `projects`: names they already have. `aimed`: only what one
 * company or one role asks for, so an idea without a reason from there is left out.
 */
export function suggest({ shown = [], missing = [], learning = [], industries = [], role = "", skip = [], projects = [], aimed = false, max = 6 }) {
  const has = new Map(shown.map((s) => [key(s.name), s])), wants = new Map(missing.map((s) => [key(s.name), s])), learns = new Map(learning.map((n) => [key(n), n]));
  const fields = new Map(); for (const i of industries) { const name = industryOf(i.name); if (name && name !== "Other" && !fields.has(name)) fields.set(name, i); }
  const gone = new Set(skip), named = new Set(projects.map(plain)), out = [];
  for (const t of TEMPLATES) {
    if (gone.has(t.id) || named.has(plain(t.name))) continue;
    const why = [], uses = [], learn = [];
    let score = 0;
    for (const s of t.skills) {
      const k = key(s);
      if (learns.has(k)) { learn.push(learns.get(k)); score += 4; why.push({ kind: "learning", rank: 1, text: `You are learning ${learns.get(k)}.` }); }
      else if (wants.has(k)) { const w = wants.get(k); learn.push(w.name); score += 3 + Math.min(2, w.from.length - 1); why.push({ kind: "job", rank: 0, text: `${w.from[0]} asks for ${w.name}${w.from.length > 1 ? `, and so ${w.from.length === 2 ? "does one other" : `do ${w.from.length - 1} others`}` : ""}. Your log does not show it yet.` }); }
      else if (has.has(k)) { const h = has.get(k); uses.push(h.name); score += h.count ? 2 : 1; why.push({ kind: "skill", rank: 3 - Math.min(h.count, 50) / 100, text: h.count ? `Your log shows ${h.name} in ${times(h.count)}.` : `${h.name} is on your skills list.` }); }
    }
    const field = t.industries.find((i) => fields.has(i));
    if (field) { const f = fields.get(field); score += 3; why.push({ kind: "industry", rank: 2, text: f.from ? `You know ${field} from ${f.from}.` : `You said ${field} interests you.` }); }
    if (role && t.roles.test(role)) { score += 2; why.push({ kind: "role", rank: 2.5, text: `It fits the role you want: ${role}.` }); }
    if (!why.length || (aimed && !why.some((w) => w.kind === "job" || w.kind === "role"))) continue;
    // one reason of each kind first, so that three lines say three things
    const first = []; for (const w of why.sort((a, b) => a.rank - b.rank)) if (!first.some((x) => x.kind === w.kind)) first.push(w);
    out.push({ score, id: t.id, name: t.name, about: t.about, kind: t.kind, uses, learn, cards: t.cards, why: first.slice(0, 3).map(({ kind, text }) => ({ kind, text })) });
  }
  return out.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)).slice(0, max).map(({ score, ...idea }) => idea);
}
/** The board a started idea begins with: the first two cards planned, the rest still ideas. */
export const firstCards = (idea) => idea.cards.map((title, i) => ({ title, column: i < 2 ? "planned" : "idea" }));
