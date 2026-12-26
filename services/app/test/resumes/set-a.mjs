// Made-up resumes in many layouts, each with what a careful person would read in it. Nobody here is real.
// jobs: [title, company, place, start, end, number of points]; education: [school, degree, start, end].
export const SET_A = [
{ id: "plain-us", layout: "single column, title then company, months", text: `JORDAN ELLERY
Austin, TX | jordan@example.com | (000) 000-0000 | linkedin.com/in/jordan-example

PROFESSIONAL SUMMARY
Operations manager with nine years in regional distribution. Known for calm launches and clean handovers.

PROFESSIONAL EXPERIENCE

Operations Manager
Copperline Distribution, Austin, TX
March 2019 - Present
• Opened two depots on time and under budget, hiring a team of 34 people and training all of the
  shift leads personally
• Cut late deliveries from 9% to 3% by rebuilding the route plan
• Report weekly to the regional director

Shift Supervisor
Bluebonnet Grocers, Round Rock, TX
June 2015 - February 2019
• Ran the evening shift of 18 people
• Introduced a stock count that found $40,000 of missing goods

EDUCATION
BBA, Management
Lone Prairie University, 2015

SKILLS
Route planning, Excel, SAP, Team leadership
`, want: { name: "Jordan Ellery", place: "Austin, TX", links: ["linkedin.com/in/jordan-example"], jobs: [["Operations Manager", "Copperline Distribution", "Austin, TX", "2019-03", "", 3], ["Shift Supervisor", "Bluebonnet Grocers", "Round Rock, TX", "2015-06", "2019-02", 2]], education: [["Lone Prairie University", "BBA, Management", "", "2015"]], skills: ["Route planning", "Excel", "SAP", "Team leadership"] } },

{ id: "company-first", layout: "company and date on one line, title below", text: `Priya Menon
Product Manager
Bengaluru, India · priya@example.com · priyamenon.example.com

EXPERIENCE
Saffron Pay                                             Apr 2021 – Present
Senior Product Manager                                  Bengaluru
- Took the merchant app from pilot to 1.2 lakh shops
- Wrote the pricing model with finance
Quillcart                                               Jul 2017 – Mar 2021
Product Manager                                         Mumbai
- Launched returns in 11 cities
- Ran discovery with 60 sellers

EDUCATION
Indus School of Business                                2015 – 2017
MBA, Marketing
Deccan Hills College                                    2011 – 2014
B.Com

SKILLS
Roadmaps • SQL • Figma • Pricing • User interviews
`, want: { name: "Priya Menon", headline: "Product Manager", place: "Bengaluru, India", jobs: [["Senior Product Manager", "Saffron Pay", "Bengaluru", "2021-04", "", 2], ["Product Manager", "Quillcart", "Mumbai", "2017-07", "2021-03", 2]], education: [["Indus School of Business", "MBA, Marketing", "2015", "2017"], ["Deccan Hills College", "B.Com", "2011", "2014"]], skills: ["Roadmaps", "SQL", "Figma", "Pricing", "User interviews"] } },

{ id: "pipes", layout: "everything on one line with bars", text: `Daniel Osei | Data Engineer
London, UK | daniel@example.com | github.com/daniel-example

Summary
I build pipelines that people can trust.

Work Experience
Data Engineer | Thistle Analytics | London | 01/2021 – Present
• Moved nightly loads from cron to Airflow
• Halved the warehouse bill
Junior Data Engineer | Marlow & Finch Ltd | Reading | 09/2018 – 12/2020
• Built the first dbt models
• Kept 40 dashboards running

Education
BSc Computer Science | University of Wessex Downs | 2015 – 2018

Technical Skills
Python, SQL, Airflow, dbt, Snowflake, Terraform
`, want: { name: "Daniel Osei", headline: "Data Engineer", place: "London, UK", links: ["github.com/daniel-example"], jobs: [["Data Engineer", "Thistle Analytics", "London", "2021-01", "", 2], ["Junior Data Engineer", "Marlow & Finch Ltd", "Reading", "2018-09", "2020-12", 2]], education: [["University of Wessex Downs", "BSc Computer Science", "2015", "2018"]], skills: ["Python", "SQL", "Airflow", "dbt", "Snowflake", "Terraform"] } },

{ id: "same-company", layout: "one company, three roles", text: `Hannah Lindqvist
Stockholm, Sweden

Experience

Fjordbyte AB, Stockholm                          2014 – 2023
Engineering Manager                              Jan 2020 – Jun 2023
• Led three teams through the move to one platform
• Hired nine engineers
Senior Developer                                 Mar 2017 – Dec 2019
• Designed the booking engine
Developer                                        Aug 2014 – Feb 2017
• Shipped the first iOS app
• Fixed the slowest pages

Education
MSc Computer Engineering, Norrvik Tekniska Hochschule, 2009 – 2014

Languages
Swedish (native), English (fluent), German (basic)
`, want: { name: "Hannah Lindqvist", place: "Stockholm, Sweden", jobs: [["Engineering Manager", "Fjordbyte AB", "Stockholm", "2020-01", "2023-06", 2], ["Senior Developer", "Fjordbyte AB", "Stockholm", "2017-03", "2019-12", 1], ["Developer", "Fjordbyte AB", "Stockholm", "2014-08", "2017-02", 2]], education: [["Norrvik Tekniska Hochschule", "MSc Computer Engineering", "2009", "2014"]], languages: ["Swedish (native)", "English (fluent)", "German (basic)"] } },

{ id: "indian-it", layout: "Indian services, projects under a job with labels", text: `ARVIND KULKARNI
Mobile: +91 90000 00000
Email: arvind@example.com

CAREER OBJECTIVE
To work on dependable systems in a team that writes things down.

PROFESSIONAL EXPERIENCE

Company: Meridian Infotech Pvt. Ltd.
Designation: Senior Software Engineer
Duration: Aug 2019 to till date
Location: Pune

Project: Claims Portal
Client: A UK insurer
Role: Module lead
Environment: Java, Spring Boot, Oracle
Responsibilities:
• Designed the claims intake service
• Reviewed code for a team of five

Project: Policy Migration
Environment: Python, PostgreSQL
Responsibilities:
• Wrote the scripts that moved 2 million policies

Company: Tarang Softworks
Designation: Software Engineer
Duration: Jul 2016 to Jul 2019
Location: Nashik
• Maintained the billing module
• Handled month end support

TECHNICAL SKILLS
Languages: Java, Python, SQL
Frameworks: Spring Boot, Hibernate
Databases: Oracle, PostgreSQL

EDUCATIONAL QUALIFICATIONS
B.E. (Computer), Sahyadri College of Engineering, 2016, 71%
HSC, Vidya Niketan Junior College, 2012, 82%

PERSONAL DETAILS
Date of Birth: 01 January 1994
Languages Known: English, Hindi, Marathi

DECLARATION
I hereby declare that the above is true to the best of my knowledge.
`, want: { name: "Arvind Kulkarni", jobs: [["Senior Software Engineer", "Meridian Infotech Pvt. Ltd.", "Pune", "2019-08", "", 3], ["Software Engineer", "Tarang Softworks", "Nashik", "2016-07", "2019-07", 2]], groups: ["Claims Portal", "Policy Migration"], education: [["Sahyadri College of Engineering", "B.E. (Computer)", "", "2016"], ["Vidya Niketan Junior College", "HSC", "", "2012"]], skills: ["Java", "Python", "SQL", "Spring Boot", "Hibernate", "Oracle", "PostgreSQL"], languages: ["English", "Hindi", "Marathi"] } },

{ id: "date-left", layout: "dates first on a line of their own", text: `Clara Weiss
Architektin
Hamburg, Germany

Berufserfahrung

04/2020 – heute
Projektleiterin
Nordlicht Architekten GmbH, Hamburg
• Leitung von drei Schulbauten
• Abstimmung mit Behörden

10/2015 – 03/2020
Architektin
Büro Kranich, Bremen
• Entwurf und Ausschreibung

Ausbildung
2009 – 2015
Master of Arts, Architektur
Hochschule Elbufer

Kenntnisse
Revit, ArchiCAD, Rhino

Sprachen
Deutsch, Englisch
`, want: { name: "Clara Weiss", headline: "Architektin", place: "Hamburg, Germany", jobs: [["Projektleiterin", "Nordlicht Architekten GmbH", "Hamburg", "2020-04", "", 2], ["Architektin", "Büro Kranich", "Bremen", "2015-10", "2020-03", 1]], education: [["Hochschule Elbufer", "Master of Arts, Architektur", "2009", "2015"]], skills: ["Revit", "ArchiCAD", "Rhino"], languages: ["Deutsch", "Englisch"] } },

{ id: "two-col", layout: "two columns side by side in the text", text: `                         MILA HARTONO
                         UX Designer

CONTACT                  EXPERIENCE
Jakarta, Indonesia
mila@example.com         Lead UX Designer
                         Lantern Travel, Jakarta
SKILLS                   Feb 2020 - Present
Figma                    • Redesigned search for 3 million travellers
Prototyping              • Set up a panel of 200 testers
User research            • Coached two junior designers
Accessibility
                         UX Designer
LANGUAGES                Papaya Mobile, Bandung
Indonesian               Jan 2017 - Jan 2020
English                  • Drew the first design kit
                         • Tested each release with users

                         EDUCATION
                         B.Des, Visual Communication
                         Sunda Institute of Arts
                         2012 - 2016
`, want: { name: "Mila Hartono", headline: "UX Designer", place: "Jakarta, Indonesia", jobs: [["Lead UX Designer", "Lantern Travel", "Jakarta", "2020-02", "", 3], ["UX Designer", "Papaya Mobile", "Bandung", "2017-01", "2020-01", 2]], education: [["Sunda Institute of Arts", "B.Des, Visual Communication", "2012", "2016"]], skills: ["Figma", "Prototyping", "User research", "Accessibility"], languages: ["Indonesian", "English"] } },

{ id: "linkedin", layout: "the PDF a profile site exports", text: `Contact
www.linkedin.com/in/rosa-example (LinkedIn)

Top Skills
Forecasting
Financial Modelling
Power BI

Rosa Benedetti
Finance Lead at Olive Harbour Foods
Milan, Italy

Summary
Finance lead for food companies. I like short reports.

Experience

Olive Harbour Foods
Finance Lead
January 2020 - Present (4 years 2 months)
Milan, Italy
Runs planning for six plants.
Built the cash forecast the board uses.

Brenta & Sons
5 years 4 months
Senior Analyst
June 2017 - December 2019 (2 years 7 months)
Bologna, Italy
Owned the monthly close.
Analyst
September 2014 - June 2017 (2 years 10 months)
Prepared the cost reports.

Education
Università del Reno
Laurea, Economics · (2009 - 2014)
`, want: { name: "Rosa Benedetti", headline: "Finance Lead at Olive Harbour Foods", place: "Milan, Italy", links: ["www.linkedin.com/in/rosa-example"], jobs: [["Finance Lead", "Olive Harbour Foods", "Milan, Italy", "2020-01", "", 2], ["Senior Analyst", "Brenta & Sons", "Bologna, Italy", "2017-06", "2019-12", 1], ["Analyst", "Brenta & Sons", "Bologna, Italy", "2014-09", "2017-06", 1]], education: [["Università del Reno", "Laurea, Economics", "2009", "2014"]], skills: ["Forecasting", "Financial Modelling", "Power BI"] } },

{ id: "spaced-caps", layout: "letter-spaced headings", text: `S A M   W H I T L O C K
Photographer and editor

E X P E R I E N C E

Staff Photographer, The Harbour Gazette
2018 - present
* Covered 300 stories a year
* Edited the weekend pages

Assistant Photographer, Studio Kelp
2015 - 2018
* Lit and shot product work for 25 brands

E D U C A T I O N
BA Photography, Seaford College of Art, 2012 - 2015

S K I L L S
Lightroom, Photoshop, Studio lighting
`, want: { name: "Sam Whitlock", headline: "Photographer and editor", jobs: [["Staff Photographer", "The Harbour Gazette", "", "2018", "", 2], ["Assistant Photographer", "Studio Kelp", "", "2015", "2018", 1]], education: [["Seaford College of Art", "BA Photography", "2012", "2015"]], skills: ["Lightroom", "Photoshop", "Studio lighting"] } },

{ id: "broken-bullets", layout: "bullets broken over lines with no indent, as PDF text", text: `Wei Tan
Singapore | wei@example.com

WORK EXPERIENCE
Site Reliability Engineer, Orchid Cloud Pte Ltd, Singapore
May 2020 – Present
• Took the on-call rota from five pages a night to one a week by removing noisy alerts and fixing the
causes of the rest
• Wrote the runbooks used by all twelve teams and kept them short enough that people read
them during an incident
• Moved 80 services to Kubernetes
Systems Engineer, Straits Telecom, Singapore
Jul 2016 – Apr 2020
• Looked after 400 Linux servers
• Automated patching with Ansible, which saved about two working days every month across the
operations group

EDUCATION
Bachelor of Engineering, Merlion Institute of Technology, 2012 – 2016

SKILLS
Linux, Kubernetes, Ansible, Go, Prometheus
`, want: { name: "Wei Tan", place: "Singapore", jobs: [["Site Reliability Engineer", "Orchid Cloud Pte Ltd", "Singapore", "2020-05", "", 3], ["Systems Engineer", "Straits Telecom", "Singapore", "2016-07", "2020-04", 2]], points: ["Took the on-call rota from five pages a night to one a week by removing noisy alerts and fixing the causes of the rest", "Wrote the runbooks used by all twelve teams and kept them short enough that people read them during an incident"], education: [["Merlion Institute of Technology", "Bachelor of Engineering", "2012", "2016"]], skills: ["Linux", "Kubernetes", "Ansible", "Go", "Prometheus"] } },

{ id: "europass", layout: "European labelled form", text: `Curriculum Vitae

PERSONAL INFORMATION
Name: Ilse Verbruggen
Address: Ghent, Belgium
Email: ilse@example.com

WORK EXPERIENCE

15/09/2019 – Present
Occupation or position held: Laboratory Manager
Employer: Scheldt Biotech NV
Location: Ghent
– Runs a lab of eleven people
– Keeps the quality records

01/02/2014 – 31/08/2019
Occupation or position held: Research Technician
Employer: Leie Institute for Plant Health
Location: Kortrijk
– Prepared samples for field trials

EDUCATION AND TRAINING
2010 – 2013
Bachelor in Biomedical Laboratory Technology
Hogeschool Drie Rivieren

PERSONAL SKILLS
Mother tongue(s): Dutch
Other language(s): English, French
`, want: { name: "Ilse Verbruggen", place: "Ghent, Belgium", jobs: [["Laboratory Manager", "Scheldt Biotech NV", "Ghent", "2019-09", "", 2], ["Research Technician", "Leie Institute for Plant Health", "Kortrijk", "2014-02", "2019-08", 1]], education: [["Hogeschool Drie Rivieren", "Bachelor in Biomedical Laboratory Technology", "2010", "2013"]], languages: ["Dutch (native)", "English", "French"] } },

{ id: "no-bullets", layout: "paragraphs instead of bullets", text: `Thomas Beaumont
Head chef
Lyon, France

Profile
Cook first, manager second.

Experience

Head Chef, Restaurant La Tanche, Lyon
2017 to present
Leads a kitchen of nine and writes a new menu every season.
Brought food cost down from 36 to 29 percent without a smaller plate.

Sous Chef, Hotel du Parc Vert, Annecy
2012 to 2017
Ran the pass on busy nights and trained eight apprentices.

Education
CAP Cuisine, Lycée des Alpages, 2009

Languages
French, English and Italian
`, want: { name: "Thomas Beaumont", headline: "Head chef", place: "Lyon, France", jobs: [["Head Chef", "Restaurant La Tanche", "Lyon", "2017", "", 2], ["Sous Chef", "Hotel du Parc Vert", "Annecy", "2012", "2017", 1]], education: [["Lycée des Alpages", "CAP Cuisine", "", "2009"]], languages: ["French", "English", "Italian"] } },

{ id: "at-style", layout: "title at company with dates in brackets", text: `Naledi Dlamini
Cape Town, South Africa

Work
Marketing Manager at Protea Outdoors (Feb 2021 - now)
- Grew the newsletter from 4,000 to 31,000 readers
- Ran the spring campaign on a tenth of last year's budget

Content Writer at Table Bay Media (2018 - 2021)
- Wrote three articles a week
- Edited the travel guide

Volunteering
Mentor at a weekend writing club

Skills
Copywriting, SEO, Mailchimp, Google Analytics
`, want: { name: "Naledi Dlamini", place: "Cape Town, South Africa", jobs: [["Marketing Manager", "Protea Outdoors", "", "2021-02", "", 2], ["Content Writer", "Table Bay Media", "", "2018", "2021", 2]], skills: ["Copywriting", "SEO", "Mailchimp", "Google Analytics"] } },

{ id: "fresher", layout: "a graduate with projects and an internship", text: `Ishaan Verma
ishaan@example.com | github.com/ishaan-example | Jaipur, India

EDUCATION
B.Tech in Information Technology                    2020 - 2024
Aravalli Institute of Technology, Jaipur
CGPA: 8.4/10

Class XII, Hillview Public School                   2020
91%

INTERNSHIPS
Web Development Intern, Peacock Labs, Jaipur        May 2023 - Jul 2023
- Built the admissions form in React
- Wrote tests for the payment page

PROJECTS
Bus Tracker | React, Node.js, MongoDB
- Shows city buses on a map in real time
- Used by 300 students on campus
github.com/ishaan-example/bus

Exam Planner (Python, Flask)
- Makes a study plan from a syllabus

TECHNICAL SKILLS
Languages: Python, JavaScript, C++
Web: React, Node.js, Flask
Tools: Git, Docker

ACHIEVEMENTS
Won the college hackathon in 2022
`, want: { name: "Ishaan Verma", place: "Jaipur, India", links: ["github.com/ishaan-example"], jobs: [["Web Development Intern", "Peacock Labs", "Jaipur", "2023-05", "2023-07", 2]], education: [["Aravalli Institute of Technology", "B.Tech in Information Technology", "2020", "2024"], ["Hillview Public School", "Class XII", "", "2020"]], projects: ["Bus Tracker", "Exam Planner"], skills: ["Python", "JavaScript", "C++", "React", "Node.js", "Flask", "Git", "Docker"] } },

{ id: "projects-in-job", layout: "named projects as small headings inside a job", text: `Leila Haddad
Senior Frontend Developer
Dubai, UAE

EXPERIENCE

Senior Frontend Developer
Palm Commerce FZ LLC, Dubai
Jan 2021 – Present

Checkout Rebuild
• Rewrote checkout in TypeScript
• Raised completed orders by 12%

Design Kit
• Made 40 shared components
• Taught four teams to use them

Frontend Developer
Dune Interactive, Abu Dhabi
Mar 2018 – Dec 2020
• Built marketing pages for airlines

EDUCATION
BSc Computer Science
Gulf Coast University
2013 – 2017

SKILLS
TypeScript, React, CSS, Accessibility
`, want: { name: "Leila Haddad", headline: "Senior Frontend Developer", place: "Dubai, UAE", jobs: [["Senior Frontend Developer", "Palm Commerce FZ LLC", "Dubai", "2021-01", "", 4], ["Frontend Developer", "Dune Interactive", "Abu Dhabi", "2018-03", "2020-12", 1]], groups: ["Checkout Rebuild", "Design Kit"], education: [["Gulf Coast University", "BSc Computer Science", "2013", "2017"]], skills: ["TypeScript", "React", "CSS", "Accessibility"] } },

{ id: "iso-dates", layout: "year first dates", text: `Kenji Morita
Osaka, Japan

EXPERIENCE
2019-04 – present   Embedded Engineer, Kumo Robotics, Osaka
• Wrote the motor control firmware in C
• Brought up three new boards

2015-04 – 2019-03   Junior Engineer, Hoshi Instruments, Kyoto
• Tested sensors for hospital scales

EDUCATION
2011-04 – 2015-03   B.Eng Electronics, Kansai Valley University

SKILLS
C, Rust, Altium, Oscilloscopes

LANGUAGES
Japanese - Native
English - Business
`, want: { name: "Kenji Morita", place: "Osaka, Japan", jobs: [["Embedded Engineer", "Kumo Robotics", "Osaka", "2019-04", "", 2], ["Junior Engineer", "Hoshi Instruments", "Kyoto", "2015-04", "2019-03", 1]], education: [["Kansai Valley University", "B.Eng Electronics", "2011-04", "2015-03"]], skills: ["C", "Rust", "Altium", "Oscilloscopes"], languages: ["Japanese (Native)", "English (Business)"] } },

{ id: "short-years", layout: "short years with an apostrophe", text: `Grace O'Malley-Finn
Dublin, Ireland
Accountant

EMPLOYMENT HISTORY
Senior Accountant, Liffey & Moore, Dublin (Sep '19 – Present)
• Closes the books for four companies
• Trained two graduates

Accounts Assistant, Harp Hotels, Galway (Jan '16 – Aug '19)
• Matched supplier invoices
• Ran payroll for 90 staff

QUALIFICATIONS
ACCA, 2019
BSc Accounting, Corrib University, 2012 – 2015

COMPUTER SKILLS
Excel, Sage, Xero
`, want: { name: "Grace O'Malley-Finn", headline: "Accountant", place: "Dublin, Ireland", jobs: [["Senior Accountant", "Liffey & Moore", "Dublin", "2019-09", "", 2], ["Accounts Assistant", "Harp Hotels", "Galway", "2016-01", "2019-08", 2]], skills: ["Excel", "Sage", "Xero"] } },

{ id: "nurse", layout: "health worker with certificates and licences", text: `Amara Nwosu, RN
Manchester, United Kingdom
amara@example.com

PROFILE
Registered nurse with seven years on busy wards.

CLINICAL EXPERIENCE

Senior Staff Nurse, Rosewater Hospital, Manchester
November 2020 - Present
• Leads a ward of 28 beds on nights
• Teaches cannulation to new starters

Staff Nurse, St Bride's Clinic, Leeds
September 2017 - October 2020
• Cared for patients after surgery
• Kept medicine records with no errors in three audits

EDUCATION
BSc Nursing, University of the Pennines, 2014 - 2017

LICENCES AND CERTIFICATIONS
Immediate Life Support (2023)
Infection Control Level 2 (2022)

SKILLS
Cannulation, Triage, Wound care, Patient education
`, want: { name: "Amara Nwosu", place: "Manchester, United Kingdom", jobs: [["Senior Staff Nurse", "Rosewater Hospital", "Manchester", "2020-11", "", 2], ["Staff Nurse", "St Bride's Clinic", "Leeds", "2017-09", "2020-10", 2]], education: [["University of the Pennines", "BSc Nursing", "2014", "2017"]], certificates: 2, skills: ["Cannulation", "Triage", "Wound care", "Patient education"] } },

{ id: "margin-heads", layout: "headings in the left margin, text beside them", text: `Oskar Nyberg
Oslo, Norway

PROFILE       Teacher of maths and physics who likes a full whiteboard.

EXPERIENCE    Physics Teacher, Granli School, Oslo          2016 – Present
              • Teaches five classes of 30
              • Started the robotics club

              Tutor, Fjell Learning, Bergen                 2013 – 2016
              • Taught maths to adults in the evening

EDUCATION     MSc Physics, University of Nordmark           2011 – 2013

SKILLS        Curriculum design, GeoGebra, Python
`, want: { name: "Oskar Nyberg", place: "Oslo, Norway", jobs: [["Physics Teacher", "Granli School", "Oslo", "2016", "", 2], ["Tutor", "Fjell Learning", "Bergen", "2013", "2016", 1]], education: [["University of Nordmark", "MSc Physics", "2011", "2013"]], skills: ["Curriculum design", "GeoGebra", "Python"] } },

{ id: "dash-lines", layout: "company dash title, dates below, no blank lines", text: `Beatriz Carvalho
São Paulo, Brazil
Experience
Ipê Logística — Supply Chain Analyst
Aug 2020 – Present
Plans stock for 14 warehouses.
Wrote the forecast that cut empty shelves by a third.
Capivara Foods — Buyer
Feb 2016 – Jul 2020
Bought packaging for five factories.
Education
Universidade do Cerrado
Bachelor of Logistics, 2011 – 2015
Skills
SAP, Excel, Forecasting, Negotiation
Languages
Portuguese (native), English (advanced), Spanish (intermediate)
`, want: { name: "Beatriz Carvalho", place: "São Paulo, Brazil", jobs: [["Supply Chain Analyst", "Ipê Logística", "", "2020-08", "", 2], ["Buyer", "Capivara Foods", "", "2016-02", "2020-07", 1]], education: [["Universidade do Cerrado", "Bachelor of Logistics", "2011", "2015"]], skills: ["SAP", "Excel", "Forecasting", "Negotiation"], languages: ["Portuguese (native)", "English (advanced)", "Spanish (intermediate)"] } },

{ id: "tabular-edu", layout: "Indian table of marks, bars between cells", text: `Sneha Reddy
Hyderabad, India | sneha@example.com

PROFILE SUMMARY
• 5 years in test automation
• Strong in Selenium and API testing

WORK EXPERIENCE
Senior QA Engineer | Charminar Systems Pvt Ltd | Jan 2022 – Till Date
• Built the regression suite of 1,800 cases
• Cut the test run from 6 hours to 70 minutes
QA Engineer | Golconda Softech | Jun 2018 – Dec 2021
• Tested the claims module across four browsers
• Logged and tracked 900 defects

ACADEMIC DETAILS
Degree | Institute | Year | Percentage
B.Tech (CSE) | Musi Institute of Technology | 2018 | 78%
Intermediate | Pragati Junior College | 2014 | 94%
SSC | Vidya High School | 2012 | 92%

SKILL SET
Selenium, Postman, Java, Jenkins, JIRA

CERTIFICATIONS
• ISTQB Foundation Level
• Certified Scrum Master, 2021
`, want: { name: "Sneha Reddy", place: "Hyderabad, India", jobs: [["Senior QA Engineer", "Charminar Systems Pvt Ltd", "", "2022-01", "", 2], ["QA Engineer", "Golconda Softech", "", "2018-06", "2021-12", 2]], education: [["Musi Institute of Technology", "B.Tech (CSE)", "", "2018"], ["Pragati Junior College", "Intermediate", "", "2014"], ["Vidya High School", "SSC", "", "2012"]], skills: ["Selenium", "Postman", "Java", "Jenkins", "JIRA"], certificates: 2 } },

{ id: "jobs-no-points", layout: "older jobs listed with no points", text: `Victor Almeida
Lisbon, Portugal

EXPERIENCE

Technical Director, Tejo Films, Lisbon
2018 – Present
• Runs the camera and lighting store

Camera Operator, Alfama Studio, Lisbon
2012 – 2018

Camera Assistant, Rio Pictures, Porto
2009 – 2012

EDUCATION
Diploma in Cinema, Escola do Mar, 2007 – 2009
`, want: { name: "Victor Almeida", place: "Lisbon, Portugal", jobs: [["Technical Director", "Tejo Films", "Lisbon", "2018", "", 1], ["Camera Operator", "Alfama Studio", "Lisbon", "2012", "2018", 0], ["Camera Assistant", "Rio Pictures", "Porto", "2009", "2012", 0]], education: [["Escola do Mar", "Diploma in Cinema", "2007", "2009"]] } },

{ id: "us-dense", layout: "dense banker's resume, company and place, italics lost", text: `CONNOR HAYES
New York, NY • connor@example.com

EDUCATION
HUDSON POINT UNIVERSITY                                              New York, NY
Bachelor of Science in Finance                                       May 2018
Cumulative GPA: 3.8/4.0

PROFESSIONAL EXPERIENCE
GRANITE BRIDGE CAPITAL                                               New York, NY
Associate                                                            July 2020 – Present
• Built models for eleven deals in healthcare
• Led two analysts through diligence on a $90 million purchase
Analyst                                                              July 2018 – June 2020
• Prepared board papers for eight clients

ADDITIONAL INFORMATION
Marathon runner; volunteer tax preparer
`, want: { name: "Connor Hayes", place: "New York, NY", jobs: [["Associate", "GRANITE BRIDGE CAPITAL", "New York, NY", "2020-07", "", 2], ["Analyst", "GRANITE BRIDGE CAPITAL", "New York, NY", "2018-07", "2020-06", 1]], education: [["HUDSON POINT UNIVERSITY", "Bachelor of Science in Finance", "", "2018-05"]] } },

{ id: "headings-colon", layout: "headings with colons, sub headings in a job", text: `Fatima Noor
Karachi, Pakistan
Email: fatima@example.com

Objective:
A senior role in people operations.

Experience:
HR Manager – Sindhu Textiles
March 2019 – Present
Responsibilities:
- Looks after 420 staff in two mills
- Runs the yearly pay review
Achievements:
- Brought leavers down from 22% to 13%

HR Officer – Clifton Exports
2014 – 2019
Responsibilities:
- Kept records and ran induction

Education:
MBA (Human Resources), Mehran Business School, 2014

Skills:
Payroll, Labour law, Interviewing
`, want: { name: "Fatima Noor", place: "Karachi, Pakistan", jobs: [["HR Manager", "Sindhu Textiles", "", "2019-03", "", 3], ["HR Officer", "Clifton Exports", "", "2014", "2019", 1]], education: [["Mehran Business School", "MBA (Human Resources)", "", "2014"]], skills: ["Payroll", "Labour law", "Interviewing"] } },

{ id: "french", layout: "French headings and months", text: `Élodie Marchand
Développeuse web
Nantes, France

Expérience professionnelle

Développeuse web, Agence Mistral, Nantes
Septembre 2020 – aujourd'hui
• Refonte du site d'une librairie
• Formation de deux stagiaires

Développeuse junior, Studio Cormoran, Rennes
Janvier 2018 – août 2020
• Maintenance de douze sites

Formation
Licence informatique, Université de la Loire Basse, 2014 – 2017

Compétences
PHP, Laravel, Vue.js, MySQL

Langues
Français, anglais
`, want: { name: "Élodie Marchand", headline: "Développeuse web", place: "Nantes, France", jobs: [["Développeuse web", "Agence Mistral", "Nantes", "2020-09", "", 2], ["Développeuse junior", "Studio Cormoran", "Rennes", "2018-01", "2020-08", 1]], education: [["Université de la Loire Basse", "Licence informatique", "2014", "2017"]], skills: ["PHP", "Laravel", "Vue.js", "MySQL"], languages: ["Français", "anglais"] } },

{ id: "skills-first", layout: "skills matrix first, terse jobs, website links", text: `Noah Feldman
Freelance developer · noahfeldman.dev · github.com/noah-example
Tel Aviv, Israel

SKILLS
Languages        Go, TypeScript, SQL
Infrastructure   AWS (Lambda, S3, DynamoDB), Terraform
Practices        Code review, Pairing

SELECTED PROJECTS
Tideline – open source job queue in Go
Used in production by a dozen small teams.
https://github.com/noah-example/tideline

Ferryman – command line tool that copies databases
Handles tables of a billion rows.

EXPERIENCE
Freelance Developer, 2019 – Present
• Built booking software for three clinics
• Moved a news site to AWS

Backend Developer, Carmel Networks, 2015 – 2019
• Wrote the billing service
`, want: { name: "Noah Feldman", headline: "Freelance developer", place: "Tel Aviv, Israel", links: ["noahfeldman.dev", "github.com/noah-example"], jobs: [["Freelance Developer", "", "", "2019", "", 2], ["Backend Developer", "Carmel Networks", "", "2015", "2019", 1]], skills: ["Go", "TypeScript", "SQL", "AWS", "Lambda", "S3", "DynamoDB", "Terraform", "Code review", "Pairing"], projects: ["Tideline", "Ferryman"] } },

{ id: "numeric-dots", layout: "dotted dates, company first, German commas", text: `Jonas Brandt
Leipzig, Germany

EXPERIENCE

Falkenried Maschinenbau GmbH, Leipzig
Production Planner
01.2018 - 06.2024
- Planned two shifts of 60 people
- Brought set-up time down by a quarter

Elster Logistik AG, Halle
Warehouse Clerk
08.2013 - 12.2017
- Ran goods in

EDUCATION
Ausbildung zum Industriekaufmann, Berufsschule Leipzig, 2010 - 2013

LANGUAGES
German: native
English: B2
`, want: { name: "Jonas Brandt", place: "Leipzig, Germany", jobs: [["Production Planner", "Falkenried Maschinenbau GmbH", "Leipzig", "2018-01", "2024-06", 2], ["Warehouse Clerk", "Elster Logistik AG", "Halle", "2013-08", "2017-12", 1]], education: [["Berufsschule Leipzig", "Ausbildung zum Industriekaufmann", "2010", "2013"]], languages: ["German (native)", "English (B2)"] } },

{ id: "docx-bullets", layout: "Word text: hyphen bullets, tabs before dates, page marks", text: `Chloe Bennett
Customer support lead
chloe@example.com\t+00 000 000 000\tBrisbane, Australia

Experience

Support Lead, Wattle Software\tFeb 2022 – Present
- Leads a team of eight across two time zones
- Wrote 60 help pages, which cut repeat questions
Page 1 of 2
Chloe Bennett
- Chose and set up the new ticket tool

Support Agent, Banksia Bank\tNov 2018 – Jan 2022
- Answered 40 calls a day
- Trained new starters

Education
Certificate in Business, Moreton College\t2017

Skills
Zendesk, Writing, Coaching, Reporting
`, want: { name: "Chloe Bennett", headline: "Customer support lead", place: "Brisbane, Australia", jobs: [["Support Lead", "Wattle Software", "", "2022-02", "", 3], ["Support Agent", "Banksia Bank", "", "2018-11", "2022-01", 2]], points: ["Wrote 60 help pages, which cut repeat questions"], education: [["Moreton College", "Certificate in Business", "", "2017"]], skills: ["Zendesk", "Writing", "Coaching", "Reporting"] } },

{ id: "since-onwards", layout: "since and onwards, months only once", text: `Yusuf Demir
Istanbul, Turkey

Experience

Civil Engineer, Bosphorus Construction, Istanbul
Since June 2021
• Checks concrete works on two bridges
• Signs off weekly reports

Site Engineer Intern, Galata Yapi, Istanbul
June – September 2019
• Measured and logged daily progress

Education
BSc Civil Engineering, Marmara Kiyi University
2016 – 2020

Skills
AutoCAD, Primavera, Surveying
`, want: { name: "Yusuf Demir", place: "Istanbul, Turkey", jobs: [["Civil Engineer", "Bosphorus Construction", "Istanbul", "2021-06", "", 2], ["Site Engineer Intern", "Galata Yapi", "Istanbul", "2019-06", "2019-09", 1]], education: [["Marmara Kiyi University", "BSc Civil Engineering", "2016", "2020"]], skills: ["AutoCAD", "Primavera", "Surveying"] } },

{ id: "academic", layout: "researcher with papers and grants", text: `Dr. Anika Sorensen
Postdoctoral Researcher, Marine Ecology
Aarhus, Denmark

RESEARCH EXPERIENCE

Postdoctoral Researcher
Kattegat Institute, Aarhus
2021 – Present
• Leads field work on eelgrass at nine sites
• Supervises two master's students

PhD Fellow
University of Limfjord, Aalborg
2017 – 2021
• Mapped 60 km of coast by drone

EDUCATION
PhD Marine Biology, University of Limfjord, 2021
MSc Biology, University of Limfjord, 2016

PUBLICATIONS
Sorensen A. and others. Eelgrass after storms. 2022.
Sorensen A. Counting meadows from the air. 2020.

TECHNICAL SKILLS
R, Python, QGIS, Diving
`, want: { name: "Anika Sorensen", headline: "Postdoctoral Researcher, Marine Ecology", place: "Aarhus, Denmark", jobs: [["Postdoctoral Researcher", "Kattegat Institute", "Aarhus", "2021", "", 2], ["PhD Fellow", "University of Limfjord", "Aalborg", "2017", "2021", 1]], education: [["University of Limfjord", "PhD Marine Biology", "", "2021"], ["University of Limfjord", "MSc Biology", "", "2016"]], skills: ["R", "Python", "QGIS", "Diving"] } },

{ id: "years-in-text", layout: "years inside sentences, a gap note, hyphenated words over lines", text: `Olga Petrenko
Kyiv, Ukraine | olga@example.com

WORK EXPERIENCE (8 YEARS)

Head of Logistics, Dnipro Grain
Aug 2019- Present
• Between 2020 and 2022 kept deliveries going through three moves of the main ware-
house
• In 2023 opened a second line, the first new one since 2011
• Won the company prize, 2021

Career break, 2018 - 2019

Logistics Specialist, Karpaty Timber
Mar 2015 -Dec 2017
• Planned trains to four ports

EDUCATION & TRAINING
Master's degree, Transport, Podil State University (2010-2015)

SKILLS & TOOLS
SAP TM, Excel, Customs rules
`, want: { name: "Olga Petrenko", place: "Kyiv, Ukraine", jobs: [["Head of Logistics", "Dnipro Grain", "", "2019-08", "", 3], ["Career break", "", "", "2018", "2019", 0], ["Logistics Specialist", "Karpaty Timber", "", "2015-03", "2017-12", 1]], education: [["Podil State University", "Master's degree, Transport", "2010", "2015"]], skills: ["SAP TM", "Excel", "Customs rules"] } },

{ id: "one-line-jobs", layout: "several short jobs, one line each, as bullets", text: `Finn Gallagher
Actor and barista, Belfast, Northern Ireland

EXPERIENCE
• Barista, Lagan Coffee, 2021 - Present
• Usher, Titanic Quarter Theatre, 2019 - 2021
• Waiter, Cave Hill Hotel, 2017 - 2019

SKILLS
Latte art, Till work, Stage combat
`, want: { name: "Finn Gallagher", headline: "Actor and barista", place: "Belfast, Northern Ireland", jobs: [["Barista", "Lagan Coffee", "", "2021", "", 0], ["Usher", "Titanic Quarter Theatre", "", "2019", "2021", 0], ["Waiter", "Cave Hill Hotel", "", "2017", "2019", 0]], skills: ["Latte art", "Till work", "Stage combat"] } },

{ id: "government", layout: "government form, everything labelled", text: `Name: Sunil Kamble
Address: Nagpur, Maharashtra
E-mail: sunil@example.com

EMPLOYMENT RECORD

Organization: Vidarbha Water Board
Post: Junior Engineer
Period: 07/2018 - Present
Place: Nagpur
Duties:
1. Inspects pumping stations in two districts
2. Prepares tenders for pipe repair

Organization: Orange City Constructions
Post: Site Supervisor
Period: 06/2015 - 06/2018
Place: Wardha
Duties:
1. Supervised a crew of 25

ACADEMIC QUALIFICATIONS
Diploma in Civil Engineering, Government Polytechnic Nagpur, 2015, First class
S.S.C., Maharashtra Board, 2012

COMPUTER KNOWLEDGE
AutoCAD, MS Excel
`, want: { name: "Sunil Kamble", place: "Nagpur, Maharashtra", jobs: [["Junior Engineer", "Vidarbha Water Board", "Nagpur", "2018-07", "", 2], ["Site Supervisor", "Orange City Constructions", "Wardha", "2015-06", "2018-06", 1]], education: [["Government Polytechnic Nagpur", "Diploma in Civil Engineering", "", "2015"], ["Maharashtra Board", "S.S.C.", "", "2012"]], skills: ["AutoCAD", "MS Excel"] } },

{ id: "executive", layout: "long executive resume, company lines describe the company", text: `VICTORIA ASHWORTH
Chief Operating Officer
Geneva, Switzerland | victoria@example.com

EXECUTIVE SUMMARY
Operator for companies between their second and their thousandth hire.

CAREER HIGHLIGHTS
• Took two companies through sale

PROFESSIONAL EXPERIENCE

ALPENROSE MEDICAL SA, Geneva                                             2018 – Present
A maker of small heart pumps with 600 staff.
Chief Operating Officer (2021 – Present)
• Doubled output with the same floor space
• Brought scrap down from 8% to 2%
VP Operations (2018 – 2021)
• Opened the plant in Lyon

LAKESIDE INSTRUMENTS LTD, Zurich                                         2011 – 2018
Director of Manufacturing
• Ran three factories and a team of 240

EDUCATION
MBA, Lac Bleu Business School, 2010
MEng, Mechanical Engineering, Jura University, 2004

BOARD ROLES
Swiss Young Engineers, 2020 – Present
`, want: { name: "Victoria Ashworth", headline: "Chief Operating Officer", place: "Geneva, Switzerland", jobs: [["Chief Operating Officer", "ALPENROSE MEDICAL SA", "Geneva", "2021", "", 2], ["VP Operations", "ALPENROSE MEDICAL SA", "Geneva", "2018", "2021", 1], ["Director of Manufacturing", "LAKESIDE INSTRUMENTS LTD", "Zurich", "2011", "2018", 1]], education: [["Lac Bleu Business School", "MBA", "", "2010"], ["Jura University", "MEng, Mechanical Engineering", "", "2004"]] } },

{ id: "no-headings", layout: "no headings at all but one", text: `Pedro Alonso
Warehouse worker, Zaragoza, Spain
pedro@example.com

Work
Forklift Operator, Ebro Pallets, Zaragoza, 2019 - now
Loads up to 40 trucks a day. No accidents in five years.
Picker, Moncayo Foods, Zaragoza, 2016 - 2019
Picked orders on the night shift.

Licences
Forklift licence, renewed 2024
Driving licence B
`, want: { name: "Pedro Alonso", headline: "Warehouse worker", place: "Zaragoza, Spain", jobs: [["Forklift Operator", "Ebro Pallets", "Zaragoza", "2019", "", 1], ["Picker", "Moncayo Foods", "Zaragoza", "2016", "2019", 1]], certificates: 2 } },

{ id: "bracket-place", layout: "place and dates in brackets, title in capitals", text: `Aisha Rahman
Dhaka, Bangladesh
aisha@example.com

PROFESSIONAL BACKGROUND

PROGRAMME OFFICER
Padma Relief Trust (Dhaka, Bangladesh) | 03/2020 – Present
» Runs clean water work in 60 villages
» Writes the quarterly report for donors

FIELD ASSISTANT
Meghna Farmers' Union (Barisal) | 01/2017 – 02/2020
» Visited 15 farms a week

ACADEMIC BACKGROUND
MSS in Development Studies, University of the Delta, 2016

SKILLS
Report writing; Budgeting; Interviewing; Bangla typing

INTERESTS
River swimming, chess
`, want: { name: "Aisha Rahman", place: "Dhaka, Bangladesh", jobs: [["PROGRAMME OFFICER", "Padma Relief Trust", "Dhaka, Bangladesh", "2020-03", "", 2], ["FIELD ASSISTANT", "Meghna Farmers' Union", "Barisal", "2017-01", "2020-02", 1]], education: [["University of the Delta", "MSS in Development Studies", "", "2016"]], skills: ["Report writing", "Budgeting", "Interviewing", "Bangla typing"] } },
];
