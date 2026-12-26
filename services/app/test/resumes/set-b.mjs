// Ten more made-up resumes, written before the reader was tuned and never used to tune it, so the figure
// they give is closer to what a resume we have not seen gets. Nobody here is real.
export const SET_B = [
{ id: "retail", layout: "retail worker, dates right, place in brackets", text: `Megan Price
Cardiff, Wales
megan@example.com

ABOUT ME
Friendly store manager who knows her stock.

WORK HISTORY

Store Manager, Daffodil Books (Cardiff)          Oct 2019 - Present
• Manages 12 staff and a yearly turnover of 1.1 million
• Started the Thursday reading night

Sales Assistant, Penarth Toys (Penarth)          Mar 2016 - Sep 2019
• Served customers and set the window

EDUCATION
A-Levels in English and History, Llandaff High School, 2014 - 2016

KEY SKILLS
Stock control, Hiring, Till systems, Visual merchandising
`, want: { name: "Megan Price", place: "Cardiff, Wales", jobs: [["Store Manager", "Daffodil Books", "Cardiff", "2019-10", "", 2], ["Sales Assistant", "Penarth Toys", "Penarth", "2016-03", "2019-09", 1]], education: [["Llandaff High School", "A-Levels in English and History", "2014", "2016"]], skills: ["Stock control", "Hiring", "Till systems", "Visual merchandising"] } },

{ id: "bold-company", layout: "company line, then title and dates, then place", text: `Rahul Bhatt
Ahmedabad, India | rahul@example.com | linkedin.com/in/rahul-example

EXPERIENCE

Sabarmati Digital
Lead Android Developer | Jan 2020 - Present
Ahmedabad, India
• Rewrote the shopping app in Kotlin
• Brought crashes down from 2.1% to 0.2%

Gir Technologies
Android Developer | Jun 2016 - Dec 2019
Surat, India
• Shipped 14 releases of the farm app

EDUCATION
M.Sc. IT, Narmada University, 2014 - 2016
BCA, Narmada University, 2011 - 2014

SKILLS
Kotlin, Java, Android, Firebase, Jetpack Compose
`, want: { name: "Rahul Bhatt", place: "Ahmedabad, India", links: ["linkedin.com/in/rahul-example"], jobs: [["Lead Android Developer", "Sabarmati Digital", "Ahmedabad, India", "2020-01", "", 2], ["Android Developer", "Gir Technologies", "Surat, India", "2016-06", "2019-12", 1]], education: [["Narmada University", "M.Sc. IT", "2014", "2016"], ["Narmada University", "BCA", "2011", "2014"]], skills: ["Kotlin", "Java", "Android", "Firebase", "Jetpack Compose"] } },

{ id: "spanish", layout: "Spanish headings", text: `Lucía Ferrer Vidal
Diseñadora gráfica
Valencia, España

EXPERIENCIA LABORAL

Diseñadora gráfica, Taller Naranja, Valencia
Marzo 2019 – Actualidad
• Identidad de veinte marcas locales
• Carteles para la feria del libro

Diseñadora junior, Imprenta Turia, Valencia
Enero 2016 – Febrero 2019
• Preparación de archivos para imprenta

FORMACIÓN
Grado en Diseño Gráfico, Escuela Superior del Turia, 2011 – 2015

IDIOMAS
Español (nativo), Inglés (B2)

HABILIDADES
Illustrator, InDesign, Photoshop
`, want: { name: "Lucía Ferrer Vidal", headline: "Diseñadora gráfica", place: "Valencia, España", jobs: [["Diseñadora gráfica", "Taller Naranja", "Valencia", "2019-03", "", 2], ["Diseñadora junior", "Imprenta Turia", "Valencia", "2016-01", "2019-02", 1]], education: [["Escuela Superior del Turia", "Grado en Diseño Gráfico", "2011", "2015"]], skills: ["Illustrator", "InDesign", "Photoshop"], languages: ["Español (nativo)", "Inglés (B2)"] } },

{ id: "two-col-right-side", layout: "two columns, the narrow one on the right", text: `Hugo Laurent
Civil servant turned data analyst

WORK EXPERIENCE                                SKILLS
Data Analyst                                   Tableau
City of Sainte-Rive                            SQL
Sep 2020 - Present                             R
• Publishes the monthly traffic report         Statistics
• Cleaned ten years of road data
                                               LANGUAGES
Policy Officer                                 French
Ministry of Harbours                           English
Jan 2015 - Aug 2020
• Wrote briefs for the minister                CERTIFICATIONS
• Answered letters from the public             Tableau Desktop Specialist

EDUCATION
Master in Public Policy
Institut du Fleuve
2012 - 2014
`, want: { name: "Hugo Laurent", headline: "Civil servant turned data analyst", jobs: [["Data Analyst", "City of Sainte-Rive", "", "2020-09", "", 2], ["Policy Officer", "Ministry of Harbours", "", "2015-01", "2020-08", 2]], education: [["Institut du Fleuve", "Master in Public Policy", "2012", "2014"]], skills: ["Tableau", "SQL", "R", "Statistics"], languages: ["French", "English"], certificates: 1 } },

{ id: "consultant", layout: "consultant with clients under one firm", text: `Emeka Obi
Lagos, Nigeria

PROFESSIONAL EXPERIENCE

Senior Consultant, Baobab Advisory, Lagos
February 2019 to date

Client: A national bank
• Mapped 45 processes and removed 12 of them
• Trained branch managers in six states

Client: A cement maker
• Built the cost model used for the new kiln

Associate Consultant, Harmattan Partners, Abuja
August 2015 to January 2019
• Ran surveys of 2,000 households

EDUCATION
BSc Economics, University of the Benue Valley, 2010 – 2014

SKILLS
Process mapping, Excel, Facilitation, Survey design
`, want: { name: "Emeka Obi", place: "Lagos, Nigeria", jobs: [["Senior Consultant", "Baobab Advisory", "Lagos", "2019-02", "", 3], ["Associate Consultant", "Harmattan Partners", "Abuja", "2015-08", "2019-01", 1]], education: [["University of the Benue Valley", "BSc Economics", "2010", "2014"]], skills: ["Process mapping", "Excel", "Facilitation", "Survey design"] } },

{ id: "year-table", layout: "years in the left column, one line per job", text: `ANNA KOWALCZYK
Kraków, Poland

SUMMARY
Translator from Polish and Ukrainian into English.

CAREER HISTORY
2020 – now      Senior Translator, Wisła Words, Kraków
                Translates contracts and court papers.
2016 – 2020     Translator, Orzeł Press, Warsaw
                Translated eleven novels.
2014 – 2016     Trainee, Orzeł Press, Warsaw

EDUCATION
2009 – 2014     MA English Philology, Jagoda University, Kraków

LANGUAGES
Polish, Ukrainian, English, Russian
`, want: { name: "Anna Kowalczyk", place: "Kraków, Poland", jobs: [["Senior Translator", "Wisła Words", "Kraków", "2020", "", 1], ["Translator", "Orzeł Press", "Warsaw", "2016", "2020", 1], ["Trainee", "Orzeł Press", "Warsaw", "2014", "2016", 0]], education: [["Jagoda University", "MA English Philology", "2009", "2014"]], languages: ["Polish", "Ukrainian", "English", "Russian"] } },

{ id: "markdown-ish", layout: "plain text with arrows and tech lines", text: `Tyler Brooks
Full stack developer
Denver, CO
tylerbrooks.io | github.com/tyler-example

Work Experience

Full Stack Developer @ Elk Ridge Software
Denver, CO
05/2021 - Current
➔ Built the invoicing screens end to end
➔ Added single sign on for 90 customers
Tech: React, Node.js, PostgreSQL

Web Developer @ Aspen Interactive
Boulder, CO
08/2018 - 04/2021
➔ Made and hosted 25 client sites
Tech: PHP, WordPress

Projects

Trailhead: a map of quiet hiking trails
Tech: React Native, Expo

Education

BS Computer Science, Front Range University, 2014 - 2018

Skills

JavaScript, React, Node.js, PostgreSQL, WordPress
`, want: { name: "Tyler Brooks", headline: "Full stack developer", place: "Denver, CO", links: ["tylerbrooks.io", "github.com/tyler-example"], jobs: [["Full Stack Developer", "Elk Ridge Software", "Denver, CO", "2021-05", "", 2], ["Web Developer", "Aspen Interactive", "Boulder, CO", "2018-08", "2021-04", 1]], projects: ["Trailhead"], education: [["Front Range University", "BS Computer Science", "2014", "2018"]], skills: ["JavaScript", "React", "Node.js", "PostgreSQL", "WordPress"] } },

{ id: "indian-bank", layout: "bank officer, promotions listed under one bank", text: `DEEPA IYER
Chennai, Tamil Nadu | deepa@example.com

CAREER SUMMARY
Branch banker with twelve years in retail lending.

WORK EXPERIENCE

COROMANDEL PEOPLE'S BANK, Chennai
Branch Manager (Apr 2019 – Present)
• Runs a branch of 21 staff
• Grew home loans from 40 crore to 95 crore
Assistant Manager (Jun 2015 – Mar 2019)
• Cleared the audit with no open points

KAVERI FINANCE LTD, Trichy
Loan Officer (Jul 2012 – May 2015)
• Visited farms and wrote loan notes

EDUCATION
M.Com, Kaveri Arts College, 2012
B.Com, Kaveri Arts College, 2010

LANGUAGES KNOWN
Tamil, English, Hindi
`, want: { name: "Deepa Iyer", place: "Chennai, Tamil Nadu", jobs: [["Branch Manager", "COROMANDEL PEOPLE'S BANK", "Chennai", "2019-04", "", 2], ["Assistant Manager", "COROMANDEL PEOPLE'S BANK", "Chennai", "2015-06", "2019-03", 1], ["Loan Officer", "KAVERI FINANCE LTD", "Trichy", "2012-07", "2015-05", 1]], education: [["Kaveri Arts College", "M.Com", "", "2012"], ["Kaveri Arts College", "B.Com", "", "2010"]], languages: ["Tamil", "English", "Hindi"] } },

{ id: "odd-company", layout: "company names with no usual words, long title", text: `Marcus Bell
Toronto, Canada
Director of Customer Experience

EXPERIENCE

Director of Customer Experience, North America
Maple & Rye
Toronto, Canada
Sept 2021 – Present
• Sets the plan for 5 support teams
• Reports to the chief operating officer

Customer Experience Manager
Oakhaven
Toronto, Canada
Jan 2017 – Aug 2021
• Opened the second support office
• Rewrote every email customers get

EDUCATION
Humber Hill College — Diploma in Business
2012 – 2014

SKILLS
Zendesk, Coaching, Budgeting, Journey mapping
`, want: { name: "Marcus Bell", headline: "Director of Customer Experience", place: "Toronto, Canada", jobs: [["Director of Customer Experience, North America", "Maple & Rye", "Toronto, Canada", "2021-09", "", 2], ["Customer Experience Manager", "Oakhaven", "Toronto, Canada", "2017-01", "2021-08", 2]], education: [["Humber Hill College", "Diploma in Business", "2012", "2014"]], skills: ["Zendesk", "Coaching", "Budgeting", "Journey mapping"] } },

{ id: "wrapped-pdf", layout: "PDF text with bullets alone on a line and long wraps", text: `Sofia Pappas
Thessaloniki, Greece

EXPERIENCE
Chemist, Thermaikos Paints SA, Thessaloniki
Feb 2018 – Present
•
Develops water based paints and keeps the formulas, the test results and the safety sheets for
all of them in order
•
Took a new exterior paint from the bench to the shelf in seven months
Laboratory Technician, Olympos Dairy, Larissa
Oct 2014 – Jan 2018
•
Tested milk from 140 farms every morning

EDUCATION
BSc Chemistry, Aegean Shore University
2010 – 2014

SKILLS
Chromatography, Titration, Quality control
`, want: { name: "Sofia Pappas", place: "Thessaloniki, Greece", jobs: [["Chemist", "Thermaikos Paints SA", "Thessaloniki", "2018-02", "", 2], ["Laboratory Technician", "Olympos Dairy", "Larissa", "2014-10", "2018-01", 1]], points: ["Develops water based paints and keeps the formulas, the test results and the safety sheets for all of them in order"], education: [["Aegean Shore University", "BSc Chemistry", "2010", "2014"]], skills: ["Chromatography", "Titration", "Quality control"] } },
];
