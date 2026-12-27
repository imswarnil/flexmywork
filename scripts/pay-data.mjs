// Makes packages/shared/pay-data.json: what a role is paid in a country, only from published statistics that may be used again.
//
//   node scripts/pay-data.mjs <folder>      <folder> is outside the repository; files already in it are not fetched again
//
// Nothing here is estimated, converted between currencies or carried from one country to another. A figure is in the file only
// because it stands in the source, or (the survey) because it is the middle or a quarter mark of the answers people gave.
// Sources, their licences and what each figure covers are in SOURCES below and go into the file, so the app can show them.
//   US      Bureau of Labor Statistics, OEWS, through its public API (25 questions a day without a key; this asks 11); names of occupations from O*NET
//   UK      Office for National Statistics, ASHE tables 14.7a and 15.7a, full-time jobs. "x" in the source means not reliable: left out
//   Canada  Employment and Social Development Canada, the wages open data file, by the hour, whole country and provinces
//   India   Ministry of Statistics, Periodic Labour Force Survey 2025, table 51: averages of nine wide groups of work, not of a role
//   survey  Stack Overflow Developer Survey 2025, the answers as published. Under ODbL: so are the rows with s = "so" in our file
// A new year: change the addresses, run it, read the titles it prints against FAMILIES, and look at the diff.
import { execFileSync } from "node:child_process";
import { createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = process.argv[2];
if (!dir) { console.error("usage: node scripts/pay-data.mjs <folder outside the repository>"); process.exit(2); }
mkdirSync(dir, { recursive: true });
const ONS = "https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/earningsandworkinghours/datasets/";
const ONSFILE = "https://www.ons.gov.uk/file?uri=/employmentandlabourmarket/peopleinwork/earningsandworkinghours/datasets/";
const PLFS = "https://www.mospi.gov.in/uploads/publications_reports/publications_reports1780040415321_0624fb13-fb47-40bc-b470-7c7e9635c3ef_PLFS_2025_F_REV_29052026.pdf";
const CA = "https://open.canada.ca/data/dataset/adad580f-76b0-4502-bd05-20c125de9116";

const SOURCES = {
  bls: { name: "Occupational Employment and Wage Statistics", by: "U.S. Bureau of Labor Statistics", year: "", url: "https://www.bls.gov/oes/", licence: "Public domain", covers: "fixed",
    says: "Wages of employees before tax, from a survey of employers. Commissions count. Overtime, yearly bonuses and shares do not." },
  ons: { name: "Annual Survey of Hours and Earnings, tables 14.7a and 15.7a", by: "Office for National Statistics, UK", year: "2026, provisional", url: `${ONS}occupation4digitsoc2010ashetable14`, licence: "Open Government Licence v3.0", covers: "cash",
    says: "Yearly pay before tax of full-time employees who were in the same job for more than a year. Bonuses count. Shares do not. For regions only the middle is published as reliable." },
  esdc: { name: "Wages by occupation", by: "Employment and Social Development Canada", year: "2024 to 2025", url: CA, licence: "Open Government Licence, Canada", covers: "fixed",
    says: "Usual pay of employees before tax, from the Labour Force Survey. It is published by the hour." },
  plfs: { name: "Periodic Labour Force Survey, table 51", by: "Ministry of Statistics and Programme Implementation, India", year: "2025", url: PLFS, licence: "May be reproduced with credit (terms of the ministry)", covers: "fixed",
    says: "The average monthly wage of employees in a wide group of work, all of India, towns and villages. It is not about one role." },
  so: { name: "Developer Survey 2025, our count of the published answers", by: "Stack Overflow", year: "2025", url: "https://survey.stackoverflow.co/2025", licence: "Open Database License 1.0", licenceUrl: "https://opendatacommons.org/licenses/odbl/1-0/", covers: "total",
    says: "What people who answered an open survey said they earn in a year with bonuses and extras, before tax. Employed people who are paid in the country's own currency. It is not a sample of everyone in the role." },
};
// id, name, words that point to it, US SOC, UK SOC 2020, Canada NOC 2021, survey roles, India NCO division. An empty code: that source has no such role.
const FAMILIES = [
  ["software", "Software engineer", "software engineer,software developer,programmer,backend,back-end,full stack,fullstack,full-stack,sde,swe,application developer,java developer,python developer,platform engineer", "15-1252", "2134", "21232", ["Developer, full-stack", "Developer, back-end", "Developer, desktop or enterprise applications"], 2],
  ["frontend", "Front-end or web developer", "frontend,front-end,front end,web developer,ui developer,react developer", "15-1254", "2141", "21234", ["Developer, front-end"], 2],
  ["mobile", "Mobile developer", "mobile,ios,android,flutter,react native", "", "", "", ["Developer, mobile"], 2],
  ["embedded", "Embedded developer", "embedded,firmware", "", "", "", ["Developer, embedded applications or devices"], 2],
  ["game", "Game developer", "game developer,game programmer,graphics programmer", "", "", "", ["Developer, game or graphics"], 2],
  ["devops", "DevOps or cloud engineer", "devops,site reliability,sre,cloud engineer,infrastructure engineer", "", "", "", ["DevOps engineer or professional", "Cloud infrastructure engineer"], 2],
  ["qa", "Quality and test engineer", "qa,test engineer,tester,quality assurance,sdet", "15-1253", "2136", "22222", ["Developer, QA or test"], 2],
  ["security", "Security engineer or analyst", "security engineer,security analyst,cybersecurity,cyber security,infosec", "15-1212", "2135", "21220", ["Cybersecurity or InfoSec professional"], 2],
  ["sysadmin", "Network and systems administrator", "system administrator,systems administrator,sysadmin,network engineer,network administrator", "15-1244", "2137", "22220", ["System administrator"], 2],
  ["support", "IT support", "it support,help desk,helpdesk,support engineer,desktop support,technical support", "15-1232", "3132", "22221", ["Support engineer or analyst"], 3],
  ["systems", "Systems or business analyst in IT", "systems analyst,system analyst,business analyst,business systems", "15-1211", "2133", "21221", [], 2],
  ["architect", "Software or solutions architect", "software architect,solutions architect,solution architect,technical architect,enterprise architect,cloud architect", "", "", "", ["Architect, software or solutions"], 2],
  ["data-engineer", "Data engineer", "data engineer,etl,analytics engineer", "", "", "", ["Data engineer"], 2],
  ["data-scientist", "Data scientist", "data scientist,data science", "15-2051", "", "21211", ["Data scientist"], 2],
  ["ml", "Machine learning engineer", "machine learning,ml engineer,ai engineer,deep learning", "", "", "", ["AI/ML engineer"], 2],
  ["data-analyst", "Data analyst", "data analyst,business intelligence,bi analyst,reporting analyst", "", "3544", "", ["Data or business analyst"], 2],
  ["eng-manager", "Engineering or IT manager", "engineering manager,it manager,head of engineering,development manager,technology manager", "11-3021", "2132", "20012", ["Engineering manager"], 1],
  ["product", "Product manager", "product manager,product owner,head of product", "", "", "", ["Product manager"], 1],
  ["project", "Project manager", "project manager,programme manager,program manager,scrum master,delivery manager", "13-1082", "2440", "", ["Project manager"], 1],
  ["ux", "UX or interface designer", "ux,ui designer,product designer,interaction designer,interface designer", "15-1255", "", "21233", ["UX, Research Ops or UI design professional"], 2],
  ["graphic", "Graphic designer", "graphic designer,visual designer,illustrator,brand designer", "27-1024", "2142", "52120", [], 2],
  ["marketing-manager", "Marketing manager", "marketing manager,head of marketing,brand manager,growth manager", "11-2021", "2432", "10022", [], 1],
  ["marketing", "Marketing specialist", "marketing,seo,content marketing,social media,digital marketing", "13-1161", "3554", "11202", [], 2],
  ["accountant", "Accountant or auditor", "accountant,auditor,chartered accountant", "13-2011", "2421", "11100", [], 2],
  ["finance", "Financial analyst", "financial analyst,finance analyst,investment analyst,equity research", "13-2051", "2422", "11101", [], 2],
  ["finance-manager", "Financial manager", "finance manager,financial manager,financial controller,finance director", "11-3031", "1131", "10010", [], 1],
  ["bookkeeper", "Bookkeeper", "bookkeeper,book-keeper,accounts assistant,accounting clerk,payroll", "43-3031", "4122", "12200", [], 4],
  ["hr", "HR specialist or recruiter", "human resources,hr specialist,hr executive,recruiter,talent acquisition", "13-1071", "3571", "11200", [], 2],
  ["hr-manager", "HR manager", "hr manager,human resources manager,people manager,hr director", "11-3121", "1136", "10011", [], 1],
  ["consultant", "Management consultant", "management consultant,strategy consultant,consultant", "13-1111", "2431", "11201", [], 2],
  ["sales", "Sales representative", "sales representative,sales executive,account executive,sales", "41-4012", "3552", "64101", [], 3],
  ["retail", "Shop assistant", "shop assistant,sales assistant,retail,store associate", "41-2031", "7111", "64100", [], 5],
  ["service", "Customer service", "customer service,customer support,customer care,call centre,call center", "43-4051", "7219", "64409", [], 4],
  ["admin", "Administrative assistant", "administrative assistant,office assistant,secretary,administrator", "43-6014", "4159", "13110", [], 4],
  ["lawyer", "Lawyer", "lawyer,solicitor,attorney,legal counsel,advocate", "23-1011", "2412", "41101", [], 2],
  ["paralegal", "Paralegal", "paralegal,legal assistant", "23-2011", "3520", "42200", [], 3],
  ["nurse", "Registered nurse", "nurse,nursing", "29-1141", "2237", "31301", [], 2],
  ["doctor", "Family doctor", "general practitioner,family doctor,physician,doctor", "29-1215", "2211", "31102", [], 2],
  ["pharmacist", "Pharmacist", "pharmacist", "29-1051", "2251", "31120", [], 2],
  ["physio", "Physiotherapist", "physiotherapist,physical therapist", "29-1123", "2221", "31202", [], 2],
  ["social", "Social worker", "social worker", "21-1021", "2461", "41300", [], 2],
  ["primary", "Primary school teacher", "primary teacher,primary school,elementary", "25-2021", "2314", "41221", [], 2],
  ["secondary", "Secondary school teacher", "secondary teacher,high school teacher,secondary school,teacher", "25-2031", "2313", "41220", [], 2],
  ["mechanical", "Mechanical engineer", "mechanical engineer", "17-2141", "2122", "21301", [], 2],
  ["civil", "Civil engineer", "civil engineer,structural engineer", "17-2051", "2121", "21300", [], 2],
  ["electrical", "Electrical engineer", "electrical engineer", "17-2071", "2123", "21310", [], 2],
  ["production", "Industrial or process engineer", "industrial engineer,process engineer,manufacturing engineer,production engineer", "17-2112", "2125", "21321", [], 2],
  ["building-architect", "Architect of buildings", "building architect,landscape architect", "17-1011", "2451", "21200", [], 2],
  ["construction", "Construction manager", "construction manager,site manager", "11-9021", "1122", "70010", [], 1],
  ["writer", "Writer", "writer,copywriter,author,editor", "27-3043", "3412", "51111", [], 2],
  ["journalist", "Journalist", "journalist,reporter", "27-3023", "2492", "51113", [], 2],
  ["chef", "Chef", "chef,cook", "35-1011", "5434", "62200", [], 5],
  ["electrician", "Electrician", "electrician", "47-2111", "5241", "72200", [], 7],
  ["driver", "Truck driver", "truck driver,lorry driver,hgv,driver", "53-3032", "8211", "73300", [], 8],
].map(([id, name, words, us, uk, ca, so, nco]) => ({ id, name, words: words.split(","), codes: { us, uk, ca, so }, nco, titles: {} }));

const COUNTRIES = { US: ["United States", "USD"], GB: ["United Kingdom", "GBP"], CA: ["Canada", "CAD"], IN: ["India", "INR"], DE: ["Germany", "EUR"], FR: ["France", "EUR"], NL: ["Netherlands", "EUR"], IT: ["Italy", "EUR"], ES: ["Spain", "EUR"], AT: ["Austria", "EUR"], BE: ["Belgium", "EUR"], PT: ["Portugal", "EUR"], FI: ["Finland", "EUR"], GR: ["Greece", "EUR"], IE: ["Ireland", "EUR"],
  PL: ["Poland", "PLN"], SE: ["Sweden", "SEK"], CH: ["Switzerland", "CHF"], CZ: ["Czech Republic", "CZK"], DK: ["Denmark", "DKK"], NO: ["Norway", "NOK"], RO: ["Romania", "RON"], HU: ["Hungary", "HUF"], UA: ["Ukraine", "UAH"], AU: ["Australia", "AUD"], NZ: ["New Zealand", "NZD"], BR: ["Brazil", "BRL"], MX: ["Mexico", "MXN"], ZA: ["South Africa", "ZAR"], IL: ["Israel", "ILS"], TR: ["Turkey", "TRY"], SG: ["Singapore", "SGD"], JP: ["Japan", "JPY"] };
const LONG = { US: "United States of America", GB: "United Kingdom of Great Britain and Northern Ireland" };
const PROVINCES = { ON: "Ontario", QC: "Quebec", BC: "British Columbia", AB: "Alberta", MB: "Manitoba", SK: "Saskatchewan", NS: "Nova Scotia", NB: "New Brunswick", NL: "Newfoundland and Labrador", PE: "Prince Edward Island" };
const UK = ["North East", "North West", "Yorkshire and The Humber", "East Midlands", "West Midlands", "South West", "East", "London", "South East", "Wales", "Scotland", "Northern Ireland"];
const FEWEST = 40;   // fewer answers than this and the survey says nothing about a role in a country
const WIDEST = 5;    // the upper mark is this many times the lower one or more: some answered by the month and some by the year, so it says nothing either

const rows = [];
/** A row with only what the source gives. */
const add = (row) => { const r = Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined && v !== "" && !Number.isNaN(v))); if (r.mid || r.avg) rows.push(r); };
const num = (v) => { const n = Number(String(v ?? "").trim() || NaN); return Number.isFinite(n) && n > 0 ? n : undefined; };
const whole = (v) => (num(v) === undefined ? undefined : Math.round(num(v)));

async function file(name, url) {
  const to = join(dir, name);
  if (!existsSync(to) || !statSync(to).size) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${r.status} for ${url}`);
    writeFileSync(to, Buffer.from(await r.arrayBuffer()));
  }
  return to;
}

// ---- US ----
async function us() {
  const KIND = { "11": "p10", "12": "q1", "13": "mid", "14": "q3", "15": "p90", "08": "hour" };
  const ids = FAMILIES.filter((f) => f.codes.us).flatMap((f) => Object.keys(KIND).map((k) => [f, k, `OEUN0000000000000${f.codes.us.replace("-", "")}${k}`]));
  const got = new Map();
  for (let i = 0; i < ids.length; i += 25) {
    const name = join(dir, `bls-${i / 25}.json`), part = ids.slice(i, i + 25).map((x) => x[2]);
    if (!existsSync(name)) {
      const r = await fetch("https://api.bls.gov/publicAPI/v1/timeseries/data/", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ seriesid: part }) });
      const d = await r.json();
      if (d.status !== "REQUEST_SUCCEEDED") throw new Error(`BLS: ${d.status} ${d.message}`);
      writeFileSync(name, JSON.stringify(d));
    }
    for (const s of JSON.parse(readFileSync(name, "utf8")).Results.series) { const x = s.data?.[0]; if (x) { got.set(s.seriesID, num(x.value)); SOURCES.bls.year = x.year; } }
  }
  const names = new Map();
  for await (const r of csv(await file("onet.csv", "https://www.onetonline.org/find/all/All_Occupations.csv?fmt=csv"))) if (r.Code.endsWith(".00")) names.set(r.Code.slice(0, 7), r.Occupation);
  for (const f of FAMILIES.filter((x) => x.codes.us)) {
    if (!(f.titles.bls = names.get(f.codes.us))) throw new Error(`no US occupation ${f.codes.us}`);
    const v = Object.fromEntries(ids.filter((x) => x[0] === f).map(([, k, id]) => [KIND[k], got.get(id)]));
    // the middle by the hour times 2,080 is the middle by the year: a check that the series are the ones we mean
    if (v.hour && v.mid && Math.abs(v.hour * 2080 - v.mid) > 25) throw new Error(`BLS: ${f.id} does not add up`);
    add({ f: f.id, c: "US", s: "bls", p10: v.p10, q1: v.q1, mid: v.mid, q3: v.q3, p90: v.p90 });
  }
}

// ---- UK. An .xlsx is a zip of XML: read with unzip, so there is no library to trust ----
const plain = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&");
function sheet(book, name) {
  const get = (p) => execFileSync("unzip", ["-p", book, p], { maxBuffer: 1e9 }).toString();
  const tag = [...get("xl/workbook.xml").matchAll(/<sheet [^>]*>/g)].map((x) => x[0]).find((x) => x.includes(`name="${name}"`));
  const id = tag.match(/r:id="([^"]*)"/)[1], to = [...get("xl/_rels/workbook.xml.rels").matchAll(/<Relationship [^>]*>/g)].map((x) => x[0]).find((x) => x.includes(`Id="${id}"`)).match(/Target="([^"]*)"/)[1];
  return [...get(`xl/${to.replace(/^\/?xl\//, "")}`).matchAll(/<row [^>]*>(.*?)<\/row>/gs)].map((r) => Object.fromEntries([...r[1].matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>(.*?)<\/c>)/gs)].map((c) =>
    [c[1], /inlineStr/.test(c[2]) ? plain([...(c[3] || "").matchAll(/<t[^>]*>(.*?)<\/t>/gs)].map((t) => t[1]).join("")) : plain(c[3]?.match(/<v>(.*?)<\/v>/s)?.[1] ?? "")])));
}
async function uk() {
  const books = {};
  for (const [n, set] of [["14", "occupation4digitsoc2010ashetable14/2026provisional/ashetable142026provisional.zip"], ["15", "regionbyoccupation4digitsoc2010ashetable15/2026provisional/ashetable152026provisional.zip"]]) {
    const zip = await file(`ashe${n}.zip`, ONSFILE + set), to = join(dir, `ashe${n}`);
    execFileSync("unzip", ["-oq", zip, "-d", to]);
    books[n] = readdirSync(to, { recursive: true }).map(String).filter((x) => x.includes("SOC20 (4)") && x.includes(`${n}.7a`)).map((x) => join(to, x))[0];
  }
  const code = (r) => String(r.B || "").replace(/^'/, "");
  const all = new Map(sheet(books["14"], "Full-Time").map((r) => [code(r), r])), near = sheet(books["15"], "Full-Time");
  for (const f of FAMILIES.filter((x) => x.codes.uk)) {
    const r = all.get(f.codes.uk);
    f.titles.ons = r.A.trim();
    add({ f: f.id, c: "GB", s: "ons", p10: whole(r.H), q1: whole(r.J), mid: whole(r.D), q3: whole(r.O), p90: whole(r.Q) });
    for (const x of near.filter((y) => code(y) === f.codes.uk)) { const place = UK.find((p) => x.A.trim().startsWith(`${p}, `)); if (place) add({ f: f.id, c: "GB", r: place, s: "ons", q1: whole(x.J), mid: whole(x.D), q3: whole(x.O) }); }
  }
}

// ---- a CSV reader for files of any size, a row at a time ----
async function* csv(path) {
  let row = [], cell = "", quoted = false, head = null, was = "";
  for await (const part of createReadStream(path, "utf8")) for (const ch of part) {
    if (quoted) { if (ch === '"') { quoted = false; was = '"'; } else cell += ch; continue; }
    if (ch === '"') { if (was === '"') cell += '"'; quoted = true; was = ""; continue; }
    was = "";
    if (ch === ",") { row.push(cell); cell = ""; } else if (ch === "\n") {
      row.push(cell.replace(/\r$/, "")); cell = "";
      if (!head) head = row.map((h) => h.replace(/^\ufeff/, "")); else yield Object.fromEntries(head.map((h, i) => [h, row[i] ?? ""]));
      row = [];
    } else cell += ch;
  }
}

// ---- Canada ----
async function canada() {
  const by = new Map(FAMILIES.filter((f) => f.codes.ca).map((f) => [`NOC_${f.codes.ca}`, f]));
  for await (const r of csv(await file("ca.csv", `${CA}/resource/d40ef986-af07-4682-8f7f-43f019a6e588/download/2a71-das-wage2026opendata-esdc-all-18nov2026-vf.csv`))) {
    const f = by.get(r.NOC_CNP), whole = r.prov === "NAT", place = PROVINCES[r.prov];
    // a province has rows of its own and rows of its regions: the first are the ones named after it
    if (!f || (!whole && r.ER_Name !== place) || !r.Source2026_NHQ.startsWith("LFS")) continue;   // LFS: the Labour Force Survey. Other origins are older or count something else
    f.titles.esdc = r.NOC_Title_eng;
    const y = r.Annual_Wage_Flag_Salaire_annuel === "1";
    add({ f: f.id, c: "CA", r: whole ? undefined : place, s: "esdc", per: y ? undefined : "hour", q1: num(r.Quartile1_Wage_Salaire_Quartile1), mid: num(r.Median_Wage_Salaire_Median), q3: num(r.Quartile3_Wage_Salaire_Quartile3) });
  }
}

// ---- India: table 51, all India, towns and villages, women and men ----
const DIVISIONS = ["Managers", "Professionals", "Technicians and associate professionals", "Clerical support workers", "Service and sales workers", "Skilled farm, forest and fishery workers", "Craft and related trades", "Plant and machine operators", "Elementary occupations"];
async function india() {
  const text = execFileSync("pdftotext", ["-layout", await file("plfs.pdf", PLFS), "-"], { maxBuffer: 1e9 }).toString();
  const at = text.search(/rural\+urban\s+person\s*\n\s*Average wage\/salary earnings/), from = text.lastIndexOf("Table (51)", at);
  if (at < 0 || !/occupation Divisions/.test(text.slice(from, from + 400))) throw new Error("PLFS: table 51 is not where it was");
  const [pay, , people] = text.slice(at).split("\n").slice(1, 4).map((l) => (l.match(/\d[\d,]*/g) || []).map((x) => Number(x.replace(/,/g, ""))));
  if (pay.length !== 10 || people.length !== 10) throw new Error("PLFS: table 51 has another shape");
  DIVISIONS.forEach((name, i) => add({ d: i + 1, c: "IN", s: "plfs", per: "month", avg: pay[i], n: people[i], t: name }));
}

// ---- the survey ----
const mark = (list, q) => { const i = (list.length - 1) * q, lo = Math.floor(i); return Math.round(list[lo] + (list[Math.ceil(i)] - list[lo]) * (i - lo)); };
const YEARS = [["0 to 2", 0, 2], ["3 to 5", 3, 5], ["6 to 10", 6, 10], ["11 or more", 11, 99]];
async function survey() {
  const land = new Map(Object.entries(COUNTRIES).map(([c, [name, cur]]) => [LONG[c] || name, [c, cur]])), role = new Map(FAMILIES.flatMap((f) => f.codes.so.map((r) => [r, f]))), groups = new Map();
  for await (const r of csv(await file("so2025.csv", "https://github.com/StackExchange/Survey/raw/refs/heads/main/packages/archive/2025/results.csv"))) {
    const f = role.get(r.DevType), at = land.get(r.Country), pay = num(r.CompTotal);
    // ConvertedCompYearly is empty where the survey itself threw the amount out (a joke, a zero, an amount that cannot be)
    if (!f || !at || !pay || r.Employment !== "Employed" || !r.Currency.startsWith(at[1]) || !num(r.ConvertedCompYearly)) continue;
    const years = num(r.WorkExp) ?? (r.WorkExp === "0" ? 0 : NaN), band = YEARS.find(([, a, b]) => years >= a && years <= b)?.[0];
    for (const k of [`${f.id}|${at[0]}|`, band && `${f.id}|${at[0]}|${band}`]) if (k) groups.set(k, [...(groups.get(k) || []), pay]);
  }
  for (const [k, list] of [...groups].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (list.length < FEWEST) continue;
    const [f, c, years] = k.split("|"); list.sort((a, b) => a - b);
    if (mark(list, 0.75) >= WIDEST * mark(list, 0.25)) { console.log("too wide, left out:", k); continue; }
    add({ f, c, s: "so", y: years, q1: mark(list, 0.25), mid: mark(list, 0.5), q3: mark(list, 0.75), n: list.length });
  }
}

await Promise.all([us(), uk(), canada(), india(), survey()]);
const ORDER = ["bls", "ons", "esdc", "plfs", "so"], fam = new Map(FAMILIES.map((f, i) => [f.id, i]));
rows.sort((a, b) => ORDER.indexOf(a.s) - ORDER.indexOf(b.s) || (fam.get(a.f) ?? a.d) - (fam.get(b.f) ?? b.d) || a.c.localeCompare(b.c) || (a.r || "").localeCompare(b.r || "") || (YEARS.findIndex((y) => y[0] === a.y) - YEARS.findIndex((y) => y[0] === b.y)));
for (const r of rows) if (r.q1 && r.mid && r.q3 && !(r.q1 <= r.mid && r.mid <= r.q3)) throw new Error(`out of order: ${JSON.stringify(r)}`);
const out = { _about: "Made by scripts/pay-data.mjs, not by hand. Rows with s = so are under the Open Database License 1.0. f family, d group of work (India), c country, r region, s source, per hour or month (else year), y years of work, p10 q1 mid q3 p90 marks, avg average, n answers.",
  sources: SOURCES, countries: Object.fromEntries(Object.entries(COUNTRIES).filter(([c]) => rows.some((r) => r.c === c)).map(([c, [name, currency]]) => [c, { name, currency }])),
  families: FAMILIES.map(({ id, name, words, nco, titles }) => ({ id, name, words, nco, titles })), rows };
const line = (v) => JSON.stringify(v);
writeFileSync(fileURLToPath(new URL("../packages/shared/pay-data.json", import.meta.url)), `{\n"_about": ${line(out._about)},\n"sources": ${line(out.sources)},\n"countries": ${line(out.countries)},\n"families": [\n${out.families.map(line).join(",\n")}\n],\n"rows": [\n${rows.map(line).join(",\n")}\n]\n}\n`);
for (const s of ORDER) console.log(s, rows.filter((r) => r.s === s).length, "rows,", new Set(rows.filter((r) => r.s === s).map((r) => r.f || r.d)).size, "roles,", new Set(rows.filter((r) => r.s === s).map((r) => r.c)).size, "countries");
