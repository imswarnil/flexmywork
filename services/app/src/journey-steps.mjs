// The steps of a plan to a job, for each place a person may start from: fixed lists filled with what is known about them. Nothing
// is read or saved here, so the app makes the very same proposal for a guest (journey.mjs does the rest, on the server).
const DAY = 86400000;
export const HOURS_A_SKILL = 20;   // our own rule of thumb for how many skills fit into the time, said on the page
const add = (day, n) => new Date(Date.parse(day) + n * DAY).toISOString().slice(0, 10);
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const WEEKS = { "first-job": 16, "service-to-product": 20, "laid-off": 10, grow: 26, "change-field": 26, return: 14, job: 6 };
const by = (what, need, of) => ({ by: what, need, ...(of ? { of } : {}) });

/** The parts of the plan and their steps for these facts: [[part, share of the time, steps]]. A step is [words, why, measure]. */
function compose(f) {
  const role = f.role || "the role you want", learn = f.learn.map((g) => [`Learn ${g.name} and use it in something real`, g.where.length ? `Asked for in ${g.where.slice(0, 2).join(" and in ")}. Your log does not show it yet.` : "You chose it.", by("skill", 2, g.name)]);
  const target = f.targetRole ? [] : [["Put the role you want on your profile", "Openings are matched to it.", by("role", 1)]];
  const jobsFirst = f.jobs < 3 ? [[`Save three real postings for ${role}`, "The plan reads what they ask for. Real postings are the best list of what to learn.", by("saved", 3)]] : [];
  const proof = (n) => [`Write ${n} entries about work you did`, "Old work counts too. Use the real date. Everything else here is built from your log.", by("entries", n)];
  const numbers = (n) => [`Have ${n} entries with a real number in them`, "Time saved, people helped, money, size. Only what you can stand behind.", by("numbers", n)];
  const resume = [`Build a resume for ${role}`, "From your log, one page if you can.", by("resume", 1)];
  const follow = (n) => [`Follow ${count(n, "company", "companies")} you would like to work at`, "We read their openings and tell you when one fits.", by("follow", n)];
  const apply = (n, why = "Only to openings that fit. Change your resume a little for each one.") => [`Apply to ${n} jobs`, why, by("applied", n)];
  const answers = (n) => [`Be ready with ${n} answers`, "In Prepare, pick a job and mark each question you can answer aloud.", by("ready", n)];
  const page = ["Publish your website page", "One link that shows your work, for messages and forms.", by("site", 1)];
  switch (f.situation) {
    case "first-job": return [
      ["Know what you are aiming at", 0.12, [...target, ...jobsFirst, ["Talk to two people who do this job now", "Ask what they did last week, not what the job is like."]]],
      ["Have something to show", 0.38, [proof(8), ["Finish one project from start to end and write it up", "The problem, what you did, what came out. Study, volunteer and own projects count.", by("projects", 1)], ...learn]],
      ["Put it on paper", 0.15, [resume, page, ["Ask one person to read your resume and tell you what they remember", "What they forget can go."]]],
      ["Apply", 0.25, [follow(5), apply(20, "Internships and trainee jobs count."), ["Ask five people you know if their company is hiring", "A name inside helps more than one more form."]]],
      ["Interview", 0.1, [answers(8), ["Do one practice interview aloud with a friend", "Aloud, with a clock."]]]];
    case "service-to-product": return [
      ["Choose the target", 0.1, [...target, ...jobsFirst, follow(5)]],
      ["Turn client work into proof", 0.25, [proof(12), numbers(6), ["Write up two client projects as case studies", "Keep the client's name out. Say what you decided yourself, not what the team did.", by("projects", 2)]]],
      ["Close the gaps", 0.35, [...learn, ["Run something of your own that people use", "Product teams ask what happened after the release. Client work often ends there."], ["Practise problem solving in your main language, twice a week", "Many product companies test it. Look at how your target companies interview before you spend months on it."], ["Explain the design of one system you built, on one page", "Parts, data, what breaks first, what you would change."]]],
      ["Apply", 0.18, [resume, page, apply(15), ["Ask for an introduction at two of the companies you follow"]]],
      ["Interview", 0.12, [answers(10), ["Do two practice interviews, one on coding or craft and one on design"], ["Prepare what to say about your notice period and pay", "Know the lowest offer you would take before anyone asks."]]]];
    case "laid-off": return [
      ["The first week", 0.12, [["Read your exit papers and write down every date and amount", "Last pay, notice, insurance, shares. Ask in writing about anything unclear. Keep copies in Documents."], ["Work out how many months your savings cover", "It tells you how picky you can be, and for how long."], ["Tell ten people you are looking, and for what", "One line about the role is enough. Most people want to help and do not know how."], ...target]],
      ["Write it down while it is fresh", 0.13, [proof(12), numbers(5), ["Ask two colleagues for a reference", "Now, while they remember."]]],
      ["Be findable", 0.1, [resume, page, follow(5), ["Practise one calm sentence about why you left", "True and short. Then talk about the work."]]],
      ["Apply every week", 0.45, [...jobsFirst, apply(25, "A steady number each week is easier to keep than one long day."), ...learn.slice(0, 2)]],
      ["Interview", 0.2, [answers(8), ["Do one practice interview aloud"], ["Compare any offer with your lowest number before you answer"]]]];
    case "grow": return [
      ["Agree what the next level is", 0.12, [...target, ["Get the written description of the next level", "If there is none, write one and ask your manager to correct it."], ["Ask your manager what is missing, and write down the answer", "Ask for one example, not a feeling."]]],
      ["Collect proof", 0.35, [proof(20), numbers(8), ["Write up the one piece of work that best shows the next level", "The problem, what you decided, what came out.", by("projects", 1)]]],
      ["Close the gaps", 0.33, [...learn, ["Lead one thing that needs people outside your team"], ["Help one person get better at something, and log it"]]],
      ["Make it seen", 0.1, [["Show your work to people outside your team once", "A demo, a short talk or a written note."], ["Ask two people from other teams for feedback in writing"]]],
      ["Ask", 0.1, [["Write a one page case for the promotion from your log", "One line for each thing the level asks for, with the entry that shows it."], ["Have the talk with your manager, and agree a date for the answer"]]]];
    case "change-field": return [
      ["Test the idea", 0.15, [...target, ["Talk to three people who do this work", "Ask what they dislike about it."], ...jobsFirst, ["Do one small piece of this work for free or for yourself", "Before you spend on a course."]]],
      ["Carry over what counts", 0.15, [proof(10), ["Mark the skills you already have that this field asks for", "On the Skills page. More carries over than you think."]]],
      ["Learn in the open", 0.4, [...learn, ["Finish two projects in the new field and write them up", "This is what replaces years of experience.", by("projects", 2)]]],
      ["Apply", 0.2, [resume, page, follow(5), apply(20, "Look for jobs that need your old field and the new one together.")]],
      ["Interview", 0.1, [answers(8), ["Write your answer to \"Why are you changing?\"", "Two sentences: what pulled you, and what you did about it."]]]];
    case "job": return [
      ["Know what they ask for", 0.1, [[f.company ? `Read the posting${f.posting ? "" : "s"} of ${f.company} twice and mark what comes back` : "Read the posting twice and mark what comes back", "What is said twice is what they will ask about."],
        ...(f.have.length ? [[`Pick your best entry for ${f.have.slice(0, 3).map((g) => g.name).join(", ")}`, "They ask for it, and your log already shows it."]] : []),
        [f.company ? `Find one thing ${f.company} made or changed this year, and try it` : "Find one thing this company made or changed this year, and try it", "One true detail says more than a page of praise."]]],
      ["Work on what is missing", 0.5, learn.length ? [...learn, ["Build one small thing that uses it and write it up", "The problem, what you did, what came out.", by("projects", 1)]] : [["Go one step deeper in the thing they ask for most", "Your log already shows what they name."], proof(5)]],
      ["Put it on paper", 0.2, [numbers(5), ["Make a resume for this job", "From your log, with the words of the posting where they are true.", by("resume-for-job", 1)]]],
      ["Apply", 0.2, [["Ask one person who works there an honest question", "A name inside helps more than one more form."], ["Send it", f.posting ? "" : "Save the posting first, then apply from Applications.", by("applied", 1)], ["Write down what they asked you, the same evening", "It is the best thing to prepare the next talk with."]]]];
    default: return [
      ["Find your footing", 0.15, [...target, ["Write down what you did during the break", "Care, study, volunteering, health. Say only what you want to say."], ...jobsFirst]],
      ["Refresh", 0.35, [...learn, proof(10), ["Finish one small project with today's tools", "It answers the question about being out of practice.", by("projects", 1)]]],
      ["Put it on paper", 0.15, [resume, page, ["Practise one plain sentence about the break"]]],
      ["Apply", 0.25, [follow(5), apply(15, "Look for return to work programmes too."), ["Write to five people you worked with before"]]],
      ["Interview", 0.1, [answers(8), ["Do one practice interview aloud"]]]];
  }
}
const TITLE = { "first-job": (r) => `Get my first job${r ? ` as ${r}` : ""}`, "service-to-product": (r) => `Move to a product company${r ? ` as ${r}` : ""}`, "laid-off": (r) => `Find the next job${r ? ` as ${r}` : ""}`,
  grow: (r) => (r ? `Grow into ${r}` : "Get to the next level"), "change-field": (r) => (r ? `Change to ${r}` : "Change field"), return: (r) => `Return to work${r ? ` as ${r}` : ""}`,
  job: (r, c) => (c && r ? `Get ready for ${r} at ${c}` : `Get ready for ${c || r || "the job you want"}`) };

/**
 * f: { situation, role, targetRole, jobs (how many are saved), missing ([{ name, where }], most asked first), chosen (names), hours, now, target }.
 * A plan for one job also takes `company`, `posting` (is there one posting, not only a company) and `have`, what they ask for that the log shows.
 * Answers { draft, learn }. A model may write better words here one day: it gets the same facts and has to answer the same
 * shape, which goalFields checks before anything is kept.
 */
export function propose({ situation, role, targetRole = "", jobs = 0, missing = [], have = [], chosen = [], hours = 6, now, target, company = "", posting = false }) {
  const until = target || add(now, WEEKS[situation] * 7), span = Math.round((Date.parse(until) - Date.parse(now)) / DAY);
  const fits = Math.max(1, Math.min(6, Math.floor(((span / 7) * hours * 0.4) / HOURS_A_SKILL)));
  const named = chosen.map((name) => missing.find((m) => m.name.toLowerCase() === name.toLowerCase()) || { name, where: [] });
  // for one job the person picks from a short list they see, so what they picked is all of it
  const learn = situation === "job" && named.length ? named : [...named, ...missing.filter((m) => !named.includes(m))].slice(0, Math.max(named.length, fits));
  const parts = compose({ situation, role, targetRole, jobs, learn, company, posting, have });
  let from = 0;
  const steps = parts.flatMap(([, share, list], phase) => {
    const out = list.map(([text, note, measure], i) => ({ text: text.slice(0, 200), ...(note ? { note } : {}), ...(measure ? { measure } : {}), phase, due: add(now, Math.max(1, Math.round(span * (from + (share * (i + 1)) / list.length)))) }));
    from += share;
    return out;
  }).map((s) => (s.due > until ? { ...s, due: until } : s));
  return { draft: { title: TITLE[situation](role, company).slice(0, 120), situation, role, hours, target: until, phases: parts.map(([name]) => name), steps, skills: learn.map((g) => g.name) }, learn };
}
