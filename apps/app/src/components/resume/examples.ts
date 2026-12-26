// Made-up people for the gallery: each template is shown with the kind of work it is for. Nobody here is
// real, and neither are the places they worked or the numbers. The words are only ever a picture of a
// template. They are never put on a person's own resume.
import { bullet, designFor, item, section, type Doc, type Item, type Sec, type SectionKind } from '@/data/resume-doc';
import type { ThemeId } from '@/data/resume-templates';

type Job = [title: string, org: string, place: string, start: string, end: string, lines?: string[], more?: Partial<Item>];
const jobs = (kind: SectionKind, all: Job[], title?: string): Sec => ({ ...section(kind, title), items: all.map(([t, org, place, start, end, lines = [], more]) => item({ title: t, org, place, start, end, bullets: lines.map((l) => bullet(l)), ...more })) });
const words = (kind: SectionKind, text: string): Sec => ({ ...section(kind), text });
/** "Label: text" makes a line with a label. */
const lines = (kind: SectionKind, all: string[], variant?: string, title?: string): Sec => ({ ...section(kind, title), ...(variant && { variant }), bullets: all.map((l) => { const [label, text] = l.split(': '); return text ? { ...bullet(kind === 'languages' ? label : text), label: kind === 'languages' ? text : label } : bullet(l); }) });
const person = (theme: ThemeId, name: string, title: string, contact: string[], sections: Sec[]): Doc => ({ id: `example-${theme}`, name: 'Example', updatedAt: 0, v: 3, design: designFor(theme), header: { name, title, contact: contact.map((c) => bullet(c)) }, sections });

const MAKE: Record<ThemeId, () => Doc> = {
  wove: () => person('wove', 'Maya Lindqvist', 'Operations Manager', ['Leeds', 'maya.lindqvist@example.com', '+44 113 496 0143', 'maya-lindqvist.example'], [
    words('summary', 'Operations manager with nine years in warehousing and home delivery. Runs a site of 85 people across three shifts and is at her best when a process is slow, costly and nobody quite owns it.'),
    jobs('experience', [
      ['Operations Manager', 'Harrow & Finch Home Delivery', 'Leeds', '2021-04', '', ['Run a 7,000 square metre site with 85 people on three shifts and a yearly budget of £4.2 million.', 'Cut late deliveries from 9% to 3% in a year by moving the cut-off time and planning routes twice a day.', 'Brought agency spend down by £310,000 by training 22 permanent staff on a second role.', 'Led the move to a new stock system over one weekend, with no missed orders on the Monday.']],
      ['Shift Manager', 'Northgate Parcels', 'Wakefield', '2017-09', '2021-03', ['Managed 30 people on nights and took sick days from 6.1% to 3.4% in 18 months.', 'Rebuilt the returns desk so that a parcel was back on the shelf in one day, not four.', 'Trained four team leaders, three of whom now run their own shift.']],
      ['Team Leader', 'Northgate Parcels', 'Wakefield', '2015-06', '2017-08', ['Led a picking team of 12 and kept accuracy above 99.6% through two peak seasons.', 'Wrote the first picture guide for new starters, still in use at three sites.']],
    ]),
    lines('skills', ['Shift and labour planning', 'Budgeting', 'Stock systems', 'Route planning', 'Health and safety', 'Supplier contracts', 'Excel and SQL reports']),
    jobs('education', [['BA Business Management', 'Calder Valley University', 'Huddersfield', '2012', '2015']]),
    lines('certificates', ['Managing safely at work, 2022', 'Lean practitioner, 2019']),
  ]),
  chancery: () => person('chancery', 'Daniel Okafor', 'Commercial Lawyer', ['Bristol', 'daniel.okafor@example.com', '+44 117 496 0182'], [
    words('summary', 'Commercial lawyer with eight years after qualification, first in a regional firm and now in-house. Drafts and negotiates supply, software and data contracts, and explains risk to people who are not lawyers.'),
    jobs('experience', [
      ['Senior Legal Counsel', 'Severn Water Technologies', 'Bristol', '2021-02', '', ['Lead counsel for procurement: about 140 contracts a year, up to £18 million each.', 'Wrote a standard supply agreement that took the average negotiation from 41 days to 17.', 'Advised the board on two acquisitions and ran the work of outside counsel on both.', 'Trained 60 buyers and engineers to spot the clauses that need a lawyer.']],
      ['Associate, Commercial', 'Pemberton Hale LLP', 'Bristol', '2018-09', '2021-01', ['Acted for manufacturers and software companies on supply, licensing and agency agreements.', 'Ran a data protection review for 11 clients ahead of new rules, on time and on a fixed fee.', 'Supervised two trainees and led the team’s monthly case-law session.']],
      ['Trainee Solicitor', 'Pemberton Hale LLP', 'Bristol', '2016-09', '2018-08', ['Seats in commercial, property, employment and dispute resolution.']],
    ]),
    jobs('education', [['Legal Practice Course, Distinction', 'Avon School of Law', 'Bristol', '2015', '2016'], ['LLB Law, First Class', 'University of Westmoor', 'Exeter', '2012', '2015']]),
    lines('certificates', ['Admitted as a solicitor, England and Wales, 2018', 'Practitioner certificate in data protection, 2020']),
    lines('skills', ['Contract drafting', 'Negotiation', 'Data protection', 'Procurement law', 'Company secretarial work']),
  ]),
  ledgerline: () => person('ledgerline', 'Helena Voss', '', ['London', 'helena.voss@example.com', '+44 20 7946 0118'], [
    jobs('education', [
      ['MSc Finance, Distinction', 'Aldwych School of Economics', 'London', '2022-09', '2023-07', ['Thesis on the pricing of green bonds, 82 out of 100. Scholarship for the top 5% of the year.']],
      ['BSc Mathematics and Economics, First Class', 'University of Thornbury', 'Thornbury', '2019-09', '2022-06', ['Third in a class of 164. President of the investment society: 240 members, a £35,000 fund.']],
    ]),
    jobs('experience', [
      ['Analyst, Mergers and Acquisitions', 'Kestrel Row Partners', 'London', '2023-08', '', ['Worked on five sales and two purchases in industrials, worth £1.1 billion together; three have closed.', 'Built the full operating model for the £340 million sale of a packaging group, used by nine bidders.', 'Ran the data room and buyer questions on two deals at once: 1,400 questions answered inside 48 hours.', 'Wrote the comparable-company template the team of 14 now uses, which saves about six hours a pitch.', 'Trained four new analysts in modelling. Two were staffed on live deals within their first month.']],
      ['Summer Analyst, Corporate Finance', 'Marlowe Bridge Capital', 'London', '2022-06', '2022-08', ['Valued a family-owned food business three ways; the final range was used in the pitch that won the mandate.', 'Screened 180 possible buyers down to 24 and wrote the short profile of each.', 'Offered a full-time place at the end of the summer, one of three out of 19.']],
      ['Intern, Strategy', 'Tideway Rail', 'Birmingham', '2021-06', '2021-09', ['Found £2.3 million a year in unused depot leases by matching 60 contracts to real use; 41 were ended.', 'Presented the findings to the finance director and wrote the plan the team followed.']],
    ]),
    jobs('volunteering', [['Treasurer', 'Riverside Community Kitchen', 'London', '2023-10', '', ['Keep the books for a charity that serves 300 meals a week and wrote the bid that won a £25,000 grant.']]], 'Leadership and volunteering'),
    lines('skills', ['Technical: Financial modelling, Excel, Python, SQL, PowerPoint', 'Languages: English, German (native), French (working)', 'Interests: Distance running (marathon in 3 h 24), chess, choral singing'], 'groups', 'Skills and interests'),
  ]),
  plumbline: () => person('plumbline', 'Asha R.', 'Senior Software Engineer', ['Lisbon', 'asha@example.com', 'pagewatch.example', 'code.example/asha'], [
    lines('skills', ['Languages: TypeScript, Go, SQL, Python', 'Back end: Node.js, PostgreSQL, Kafka, Redis, REST and gRPC', 'Platform: AWS, Docker, Terraform, GitHub Actions, OpenTelemetry', 'Front end: React, Vite, Playwright'], 'groups'),
    jobs('experience', [
      ['Senior Software Engineer', 'Quillmate Logistics', 'Lisbon', '2024-05', '', ['Led the move to a new PostgreSQL cluster: 40 million rows backfilled in batches, every table checked with checksums, no downtime.', 'Released signed webhooks with retries for the Tracking API, so 40 customers no longer poll.', 'Fixed an N+1 query behind the shipment list, taking the p95 from 1.8 s to 240 ms.', 'Added rate limits and idempotency keys, so a retried request never creates a second shipment.', 'Rebuilt the dispatch map in React to draw 2,000 vehicles smoothly.']],
      ['Software Engineer', 'Fernhollow Health', 'Pune', '2020-07', '2024-04', ['Owned the booking service used by the web and phone apps: slots, holds and reminders behind one API.', 'Made the booking page load 38% faster by caching schedules and trimming the bundle.', 'Started the shared design system: 30 tested React components used by four teams.', 'Moved the service to containers on AWS, with deploys that drop no requests.']],
      ['Software Engineer', 'Mossgate Systems', 'Pune', '2018-08', '2020-06', ['Rewrote the nightly billing job as a queue of small tasks, cutting it from four hours to 25 minutes.', 'Turned client requirements into designs, and guided two interns through their first releases.', 'Added tests around the invoice rules, 400 cases, before anyone touched them again.']],
    ]),
    jobs('side', [
      ['Pagewatch', 'Author', '', '2023', '', ['An open-source uptime checker with a status page you can host as plain files. 1,200 stars, 14 contributors.'], { tech: 'Go, SQLite, HTMX', link: 'pagewatch.example' }],
      ['Queue Notes', 'Author', '', '2022', '', ['Short written notes on queues, retries and backoff, with small examples you can run.'], { tech: 'TypeScript, Kafka, Docker', link: 'queue-notes.example' }],
    ], 'Projects'),
    jobs('opensource', [['Postgres driver for Node.js', 'Contributor', '', '2021', '', ['Fixed two connection leaks and wrote the guide to pooling, merged in 2022.']]]),
    jobs('education', [['BEng Computer Science', 'Westfield Institute of Technology', 'Jaipur', '2014', '2018']]),
  ]),
  imprimatur: () => person('imprimatur', 'Catherine Aldous', 'Chief Operating Officer', ['Edinburgh', 'c.aldous@example.com', '+44 131 496 0127'], [
    words('summary', 'Operating executive with 22 years in healthcare and medical supply, eight of them on the executive team. Has taken two companies through rapid growth and one through a hard recovery. Known for plain targets, steady teams and margins that last.'),
    lines('achievements', ['Grew Calloway Medical from £62 million to £148 million in sales in five years, with margin up from 11% to 17%.', 'Turned a £9 million loss at Dunmore Clinics into a £4 million profit within 20 months, with no clinic closed.', 'Opened four distribution centres in three countries, each on budget and inside its planned quarter.', 'Raised staff engagement from 54 to 78 out of 100 while headcount doubled.'], 'lines', 'Key results'),
    jobs('experience', [
      ['Chief Operating Officer', 'Calloway Medical', 'Edinburgh', '2019', '', ['Lead 640 people across supply, manufacturing, quality and customer service. Report to the chief executive.', 'Set up a second source for the 40 most critical products, which kept hospitals supplied through two shortages.', 'Brought manufacturing of the top range in-house for £11 million, paid back in 26 months.', 'Built the operating team from three people to nine; two are now managing directors in the group.']],
      ['Managing Director', 'Dunmore Clinics', 'Glasgow', '2014', '2019', ['Took over 18 clinics that were losing money and led the plan that brought them back to profit.', 'Agreed new terms with 11 insurers, worth £3.2 million a year.', 'Cut the wait for a first appointment from 19 days to six.']],
      ['Operations Director', 'Halden Surgical Supply', 'Newcastle', '2009', '2014', ['Ran three warehouses and a fleet of 70. Service level rose from 91% to 98.5%.', 'Led the purchase and merger of a £14 million competitor.']],
      ['Head of Supply Planning', 'Halden Surgical Supply', 'Newcastle', '2004', '2009', ['Introduced monthly sales and operations planning and took £6 million out of stock.']],
    ]),
    jobs('volunteering', [['Non-executive Director, Chair of Audit', 'Forth Valley Hospice', 'Falkirk', '2020', ''], ['Trustee', 'Women in Health Leadership', 'Edinburgh', '2016', '2021']], 'Board roles'),
    jobs('education', [['MBA', 'Lothian Business School', 'Edinburgh', '2007', '2009'], ['BSc Chemistry', 'University of Northmoor', 'Durham', '2000', '2003']]),
  ]),
  firstproof: () => person('firstproof', 'Tomás Rey', 'Mechanical Engineering Graduate', ['Porto', 'tomas.rey@example.com', 'tomasrey.example'], [
    jobs('education', [['BEng Mechanical Engineering, 17 out of 20', 'Douro Polytechnic', 'Porto', '2023-09', '2026-07', ['Main subjects: thermodynamics, machine design, materials, control systems.', 'Final project: a low-cost test bench for small wind turbines, graded 19 out of 20.']]]),
    jobs('projects', [
      ['Wind turbine test bench', 'Final project, team of three', '', '2025-10', '2026-06', ['Designed and built a bench that measures torque and speed for rotors up to one metre, for €640 in parts.', 'Checked it against the university tunnel: results within 4% over 30 runs.', 'The department now uses it in the second-year lab.']],
      ['University racing car, suspension', 'Lead of a team of four', '', '2024-09', '2025-07', ['Redesigned the rear uprights and took 1.1 kg off the car with the same stiffness.', 'Ran the fatigue checks and wrote the design report, 6th of 38 teams.']],
    ]),
    jobs('experience', [
      ['Engineering Intern', 'Lamarca Pumps', 'Braga', '2025-07', '2025-09', ['Drew 26 parts for a new pump housing and prepared the files for the supplier.', 'Found why a seal wore out early, a surface finish out of tolerance, and wrote the fix.']],
      ['Shop Assistant, weekends', 'Livraria do Largo', 'Porto', '2023-10', '2025-06', ['Served customers and looked after the stock count for 4,000 titles.']],
    ]),
    jobs('volunteering', [['Workshop Helper', 'Porto Repair Café', 'Porto', '2024-02', '', ['Mend small appliances with visitors once a month, about 90 so far.']]]),
    lines('skills', ['SolidWorks', 'Finite element analysis', 'MATLAB', 'Python', '3D printing', 'Lathe and mill', 'Portuguese and English']),
  ]),
  gatefold: () => person('gatefold', 'Priya Natarajan', 'Customer Success Manager', ['Manchester', 'priya.natarajan@example.com', '+44 161 496 0155'], [
    words('summary', 'Secondary school teacher moving into customer success. Eleven years of explaining hard things clearly, planning for 150 people at a time and turning unhappy conversations around. Trained on the tools and ready to look after accounts.'),
    lines('skills', ['Training and onboarding: Planned and ran courses for 150 students a year and 40 staff, in person and online', 'Relationships: 180 family meetings a year, including the difficult ones, with notes and a next step each time', 'Data and reporting: Tracked progress for 600 students and reported to school leaders every term', 'Tools: HubSpot, Zendesk, Excel, Looker Studio, Notion'], 'groups', 'What I bring'),
    jobs('experience', [
      ['Head of Science', 'Ashdown High School', 'Manchester', '2020-09', '2026-08', ['Led a department of nine teachers and a budget of £48,000.', 'Took the share of students with a good pass from 61% to 74% in four years.', 'Chose and rolled out a new learning platform to 40 staff. 36 were using it every week after one term.', 'Wrote the help pages and ran the drop-in desk for the first six weeks.']],
      ['Science Teacher', 'Bellfield Academy', 'Salford', '2015-09', '2020-08', ['Taught five classes a year and mentored six new teachers. All six stayed in the job.', 'Started a homework club that went from 12 students to 70.']],
      ['Customer Adviser', 'Moorgate Telecom', 'Manchester', '2013-07', '2014-08', ['Handled about 45 calls a day and was in the top ten of 120 advisers for customer scores.']],
    ]),
    lines('certificates', ['Customer success, eight-week course, 2026', 'Marketing and service software, 2026']),
    jobs('education', [['Postgraduate Certificate in Education', 'Irwell University', 'Salford', '2014', '2015'], ['BSc Biology', 'Irwell University', 'Salford', '2010', '2013']]),
  ]),
  offprint: () => person('offprint', 'Dr Ingrid Solheim', 'Associate Professor of Marine Ecology', ['Department of Biology, University of Nordvik', 'ingrid.solheim@example.edu', 'solheim-lab.example'], [
    jobs('education', [['PhD in Marine Biology', 'University of Nordvik', '', '2010', '2014', ['Thesis: Kelp forest recovery after storm loss on open coasts.']], ['MSc in Ecology', 'University of Strandby', '', '2008', '2010'], ['BSc in Biology', 'University of Strandby', '', '2005', '2008']]),
    jobs('experience', [
      ['Associate Professor', 'University of Nordvik', '', '2020', '', ['Lead a group of eight: two postdoctoral researchers, four doctoral students and two technicians.', 'Teach marine ecology (120 students) and field methods (24 students) every year.']],
      ['Assistant Professor', 'University of Nordvik', '', '2016', '2020'], ['Postdoctoral Researcher', 'Institute of Coastal Research, Havsund', '', '2014', '2016'],
    ], 'Appointments'),
    jobs('publications', [
      ['Solheim, I., Brandt, M. and Osei, K. Warm winters and the slow return of kelp.', 'Journal of Northern Coastal Ecology, 41(2), 112 to 131', '', '2025', '2025'],
      ['Brandt, M. and Solheim, I. Counting urchins from the air: a test of three methods.', 'Methods in Shore Science, 12, 45 to 60', '', '2024', '2024'],
      ['Solheim, I. and Lindgren, P. What storms leave behind: ten years on one reef.', 'Marine Systems Review, 88, 201 to 224', '', '2022', '2022'],
      ['Solheim, I., Dahl, E. and Moreau, C. Nursery value of young kelp stands.', 'Journal of Northern Coastal Ecology, 35(4), 310 to 327', '', '2019', '2019'],
      ['Solheim, I. Recovery of Laminaria on wave-exposed coasts.', 'Annals of Phycology, 27, 77 to 95', '', '2015', '2015'],
    ]),
    jobs('awards', [['Kelp Futures, principal investigator, NOK 9.4 million', 'Northern Research Council', '', '2023', '2027'], ['Early Career Prize', 'Nordic Society for Marine Science', '', '2018', '2018'], ['Reef Memory, co-investigator, NOK 3.1 million', 'Coastal Fund', '', '2017', '2020']], 'Grants and awards'),
    jobs('talks', [['Keynote: Forests under water', 'Nordic Marine Meeting, Havsund', '', '2025', '2025'], ['Kelp after storms', 'International Shore Symposium, Galway', '', '2023', '2023'], ['Teaching field methods in winter', 'Biology Education Days, Strandby', '', '2021', '2021']], 'Invited talks'),
    jobs('volunteering', [['Editorial board', 'Marine Systems Review', '', '2021', ''], ['Head of the doctoral programme committee', 'University of Nordvik', '', '2022', ''], ['Reviewer for six journals, about 15 papers a year', '', '', '2015', '']], 'Service'),
    lines('languages', ['Norwegian: native', 'English: fluent', 'French: reading']),
    words('references', 'Available on request.'),
  ]),
  octavo: () => person('octavo', 'Elena Marchetti', 'Project Manager, Public Transport', ['Turin, Italy', 'elena.marchetti@example.com', '+39 011 555 0142', 'marchetti.example'], [
    words('summary', 'Project manager with ten years in rail and city transport. Works in three languages with public bodies, contractors and the people who live next to the works.'),
    jobs('experience', [
      ['Project Manager', 'Metrolinea Piemonte', 'Turin, Italy', '2021-03', '', ['Manage the renewal of 14 tram stops, €21 million, due in 2027 and two months ahead of plan.', 'Coordinate six contractors and report every month to the city and the regional fund.', 'Halved complaints during the works with a weekly note and one phone number that is always answered.']],
      ['Project Engineer', 'Alpine Rail Consult', 'Innsbruck, Austria', '2017-05', '2021-02', ['Planned night works on 38 km of line. All 112 closures ended on time.', 'Wrote tender documents for signalling in German and English, worth €8 million.']],
      ['Junior Engineer', 'Studio Tecnico Ferrero', 'Turin, Italy', '2015-10', '2017-04', ['Drew and checked platform layouts for 11 stations.', 'Prepared the accessibility report for the regional line.']],
    ]),
    jobs('education', [['Master’s degree in Civil Engineering, 110/110', 'Politecnico delle Alpi', 'Turin, Italy', '2013-09', '2015-07'], ['Bachelor’s degree in Civil Engineering', 'Politecnico delle Alpi', 'Turin, Italy', '2010-09', '2013-07']], 'Education and training'),
    lines('languages', ['Italian: native', 'English: C1', 'German: B2', 'French: A2']),
    lines('skills', ['Planning and cost control', 'Public tenders', 'Contract management', 'Work with residents', 'MS Project', 'AutoCAD']),
    lines('certificates', ['Project management professional, 2020', 'Railway safety, 2018']),
    lines('interests', ['Mountain rescue volunteer', 'Cycling']),
  ]),
  bifolium: () => person('bifolium', 'Noah Bergström', 'Marketing Manager', ['Gothenburg', 'noah.bergstrom@example.com', 'bergstrom.example'], [
    words('summary', 'Marketing manager for small brands with a good product and little time. Writes, plans and measures, and prefers one campaign done well to five done halfway.'),
    jobs('experience', [
      ['Marketing Manager', 'Tallgrove Outdoor', 'Gothenburg', '2021-08', '', ['Doubled direct sales to SEK 38 million in three years with a yearly budget that grew by 12%.', 'Moved the newsletter from offers to stories. Readers went from 9,000 to 41,000 and it now brings a fifth of sales.', 'Lead a team of three and two outside studios.', 'Set up one simple report that sales, stock and marketing read together every Monday.']],
      ['Content Lead', 'Brightwell Studio', 'Malmö', '2018-01', '2021-07', ['Planned and wrote campaigns for 17 clients in food, travel and sport.', 'Grew the studio blog into its main source of new clients: 11 in 2020.', 'Won back a client worth SEK 2 million a year by rewriting the plan with them in one afternoon.', 'Built the content calendar the whole studio works from.']],
      ['Copywriter', 'Brightwell Studio', 'Malmö', '2015-09', '2017-12', ['Wrote web pages, packaging and radio scripts, about 200 pieces a year.', 'Kept one style guide for eight brands, so any of us could pick up any of them.']],
    ]),
    lines('skills', ['Campaign planning', 'Writing and editing', 'Email and search', 'Budgets', 'Analytics', 'Brand work']),
    jobs('education', [['BA Media and Communication', 'Öresund University', 'Malmö', '2012', '2015']]),
    lines('certificates', ['Digital analytics, 2022', 'Conversion writing, 2019']),
    lines('languages', ['Swedish: native', 'English: fluent', 'Danish: good']),
  ]),
  specimen: () => person('specimen', 'Yuki Tanabe', 'Product Designer', ['yukitanabe.example', 'yuki@example.com', 'Rotterdam'], [
    words('summary', 'Product designer who starts with the words and ends with a system other people can use. Seven years in health and mobility.'),
    jobs('experience', [
      ['Senior Product Designer', 'Rijnmond Mobility', 'Rotterdam', '2022', '', ['Redesigned ticket buying for 400,000 riders. A ticket now takes four taps and 11 seconds, down from nine taps.', 'Built the design system with two engineers: 46 components, used in three apps.', 'Run a test with five riders every second week and share what we saw the same day.']],
      ['Product Designer', 'Maretak Health', 'Utrecht', '2019', '2022', ['Designed the first version of a medication diary, now used in 70 pharmacies.', 'Rewrote every screen at reading level B1. Calls to support fell by 34%.']],
    ]),
    jobs('projects', [
      ['Night Lines', 'Wayfinding for a night bus network', '', '2024', '2024', ['Map, signs and a type size that can be read at 12 metres in the rain.']],
      ['Common Forms', 'Open library of plain form patterns', '', '2023', '', ['Eighteen patterns with the reasons behind them, free to use.']],
    ], 'Selected work'),
    jobs('awards', [['Shortlisted, Public Interface', 'Low Countries Design Prize', '', '2024', '2024']]),
    lines('skills', ['Interaction design', 'Prototyping in code', 'Type and layout', 'User research', 'Design systems', 'Figma']),
    jobs('education', [['BDes Graphic Design', 'Maas Academy of Art', 'Rotterdam', '2015', '2019']]),
  ]),
  docket: () => person('docket', 'Marcus Whitfield', 'Environmental Protection Specialist', ['Denver, Colorado', 'marcus.whitfield@example.com', '(303) 555-0136'], [
    words('summary', 'Environmental specialist with 12 years in water quality at county and state level. Plans inspections, writes permits and leads public meetings. Seeking a federal post in the same field.'),
    jobs('experience', [
      ['Environmental Protection Specialist III', 'Front Range Department of Water', 'Denver, Colorado', '2019-06', '', ['40 hours per week. Supervisor: Dana Ortiz, may be contacted.', 'Plan and carry out 60 site inspections a year under state water law and write the findings within 10 days.', 'Reviewed 210 discharge permits. None has been overturned on appeal.', 'Wrote the state guidance on storm runoff at building sites, used by 48 inspectors.', 'Led nine public meetings, the largest with 340 people, and answered each written question.']],
      ['Environmental Specialist II', 'Larkspur County Health Office', 'Larkspur, Colorado', '2014-08', '2019-05', ['40 hours per week. Supervisor: Paul Renner, may be contacted.', 'Took and recorded 1,900 water samples and kept the chain of custody for every one.', 'Traced a contamination to one failed tank in six days and led the notice to 1,200 homes.', 'Trained seven new samplers and wrote the field manual.']],
      ['Laboratory Technician', 'Aspen Creek Testing', 'Boulder, Colorado', '2012-06', '2014-07', ['40 hours per week. Supervisor: Lena Hart, may be contacted.', 'Tested about 80 samples a day for metals and nitrates, with weekly checks of every instrument.']],
    ]),
    jobs('education', [['Bachelor of Science, Environmental Science', 'Pike State University', 'Colorado Springs, Colorado', '2008-08', '2012-05', ['128 semester hours, 42 of them in chemistry and hydrology.']]]),
    lines('certificates', ['Certified water quality inspector, State of Colorado, valid to 2028', '40-hour hazardous site training, renewed 2026'], undefined, 'Licences and certificates'),
    lines('skills', ['Permit review', 'Site inspection', 'Water sampling', 'ArcGIS', 'Technical writing', 'Public meetings']),
    words('references', 'Three professional references available on request.'),
  ]),
};
const made = new Map<ThemeId, Doc>();
/** The made-up resume a template is shown with. */
export function exampleFor(id: ThemeId): Doc {
  if (!made.has(id)) made.set(id, MAKE[id]());
  return made.get(id)!;
}
