// Every limit of the app API, in one place. Each keeps one person from running up the bill and keeps
// the service fast for everyone else. Later these move to a LIMITS row per plan (docs/architecture.md).
export const LIMITS = {
  bodyBytes: 16 * 1024,     // one request
  bodyBytesFor: { job: 64 * 1024, resume: 200 * 1024, "import-read": 200 * 1024, "import-save": 600 * 1024, "resume-doc": 256 * 1024, site: 48 * 1024, upskill: 64 * 1024, write: 32 * 1024 },   // the routes that carry a page of text, or a resume document
  readsAtOnce: 12,          // GETs in one `POST read`
  entryText: 2000,          // characters in one entry
  tags: 10, tagLength: 32,
  links: 5, linkLength: 300,
  project: 80,
  entrySkills: 10, skillName: 40,
  name: 80, headline: 160, place: 80, about: 1000, targetRole: 120, profileLinks: 8,
  entriesPerDay: 100,       // new entries per person per day (UTC); edits are not counted
  page: 50,                 // entries in one answer

  companies: 50, projects: 200, skills: 200, jobs: 100,   // how many of each one person may keep
  companyName: 100, industry: 80, role: 100, alias: 120,
  projectName: 100, projectAbout: 500, tech: 20,

  gifQuery: 50,
  gifsPerDay: 20,           // the free GIPHY key allows 100 searches an hour for the whole product

  linksPerDay: 20,          // pages fetched by link
  fetchMs: 8000,            // the whole fetch, redirects included
  fetchBytes: 1.5 * 1024 * 1024,
  boardBytes: 4 * 1024 * 1024, boardMs: 6000,   // a hiring system's open list of jobs
  redirects: 3,
  iconsPerDay: 40,          // sites asked for their icon, per person
  iconBytes: 24 * 1024, iconMs: 2500, iconPageBytes: 512 * 1024, iconPageMs: 3500,
  iconTotalMs: 6000,        // the site's page and its icon, all together
  pageText: 12000,          // characters of a page given back, and of a saved job
  jobTitle: 160, jobCompany: 120, jobPlace: 120, jobNotes: 2000,
  requirements: 40, requirementLength: 300,

  resumeText: 60000, resumeName: 120,
  applyCompanies: 20, applySkills: 100,
  importEntries: 400, importJobs: 40, importProjects: 60, importSkills: 150,   // what one confirmed import may hold; its entries are not counted in entriesPerDay
  importsPerDay: 10, importReadsPerDay: 40,
  languages: 20, language: 60, certificates: 40, certificate: 200,

  embedsPerDay: 170,        // calls to the embedding model: entries saved and edited, searches, reindex
  embedMs: 2500,            // one call; past this the entry is simply filled in later
  embedText: 4000,
  reindex: 25,              // entries filled by one call to reindex,
  reindexMs: 8000,          // or as many as fit in this time
  writesPerDay: 60, heavyWritesPerDay: 20,   // help with writing: jobs a day, and of those the heavy ones. What a month may cost is the plan's credits
  writerDay: 3000,          // credits a day for everybody together: US$3. The setting WRITER_DAY says another number
  writerMisses: 3,          // answers a month we could not use and paid for ourselves
  writerLog: 300,           // entries a review or a letter is chosen from
  writerRecent: 40, writerLines: 20, writerEntries: 10,   // entries read for how a person writes, lines and entries weighed for a job
  searchesPerDay: 60,       // each can read the whole log; test/cost.test.mjs says what that costs
  searchQuery: 200,
  searchScan: 3000,         // the newest entries a search looks through
  searchLimit: 50,
  searchMinCosine: 0.2,     // below this, likeness of meaning alone does not make a result
  // one search over entries, projects and resumes for a connected assistant (memory.mjs)
  memoryPieces: 120, memoryResumes: 3,       // pieces looked at, and how many resumes (the ones used last) are cut into them
  memoryText: 800, memoryPerDay: 60,         // characters of a piece a model gets, and how many new or changed pieces a day
  memoryAtOnce: 8, memoryMs: 3000,           // embeddings asked for side by side, and the time they have in one search
  proofPoints: 12, proofEach: 5, proofText: 300,     // what a job asks for, held against all of it in one call
  resumeChanges: 30,        // lines one call may change, add or leave out on a copy of a resume

  exportChars: 4_000_000,   // bytes in one export answer (a function's answer may be 6 MB)
  exportPage: 200,          // entries read at a time for it
  removeMs: 12000,          // one call to account-remove

  education: 10, school: 120, degree: 160,
  applyProjects: 20,
  icon: 32,

  folders: 50, folderDepth: 5, docs: 500, folderName: 80, docName: 120, docNote: 1000,

  siteEntries: 30,          // log entries a person may put on their public page
  siteItems: 200,           // ids in one section's list
  publicPerMinute: 120,     // reads of public pages by one warm function
  publicCacheSeconds: 300,

  // the website: what is on it, and the people who write there (sitechat.mjs). A day is a UTC day.
  siteBytes: 300 * 1024,    // one published page, as JSON (a row may be 400 KB)
  sitePictures: 24, siteCertificates: 20, siteLooking: 400, siteAlt: 200,
  siteMediaMs: 8000,        // one picture read or written while publishing
  siteAnswers: 12, siteQuestion: 160, siteAnswer: 600,   // the prepared ones
  visitorBytes: 12 * 1024,  // one request from a visitor
  askChars: 300,            // a question from a visitor
  asksPerVisitor: 60, asksPerPage: 1000,       // questions a day
  unansweredPerPage: 50, unansweredDays: 90,   // new unanswered questions kept a day, and for how long
  talkName: 80, talkCompany: 100, talkText: 2000,
  talksPerVisitor: 5, talksPerPage: 30, talksPerSender: 3,   // new talks a day; a sender is an address on one page
  saysPerVisitor: 60, saysPerPage: 200,        // further messages a day
  // counts of a public page (sitestats.mjs): what one visitor may add in a day, what one page may take in, and how long a day is kept (13 months)
  visitsPerVisitor: 20, didPerVisitor: 80, visitsPerPage: 20000, marksPerPage: 40000, countDays: 396, countPageMs: 60 * 1000,
  handleChecks: 300,        // addresses a person may look up a day, to see if one is free
  opensPerVisitor: 600,     // times a day one visitor may open a talk by its link
  talkMessages: 60,         // in one talk, both sides together (one row holds it)
  talks: 500,               // given back to the person, newest activity first
  talkDays: 365,            // without activity, then a talk deletes itself
  blockAddressDays: 30,     // how long the scrambled network address of a blocked sender is refused
  repliesPerDay: 100,
  mailsPerTalk: 10, mailsPerDay: 20, mailEveryMs: 30 * 60 * 1000,   // "there is an answer" emails

  watches: 20, watchCompany: 120, watchTitles: 10, watchTitle: 80, watchKeywords: 20, watchKeyword: 40,
  watchFindings: 60,        // openings kept on one watch: only those that fit
  watchExclude: 10, watchPlace: 120, openingText: 6000,   // characters of an opening's text looked at; none of it is kept
  watchAutoDays: 2, watchAutoAtOnce: 3,   // how old a list may be before opening the app reads it again, and how many at once
  watchChecksPerDay: 10,    // career pages read per person per day
  companyFindsPerDay: 20,   // companies looked for by name alone: up to twelve short questions to hiring systems each
  findsPerDay: 20, findMatch: 40, findShown: 40, findTitles: 3,   // searches for openings by role (find.mjs)
  watchMatch: 50,           // a score from here up is a match
  alerts: 20, alertEveryHours: 20, alertsAtOnce: 3, alertLooksPerDay: 20,   // job alerts (alerts.mjs): asked again when the app is opened
  alertFindings: 15, alertText: 2000,   // openings kept on one alert, and the characters kept of each posting

  planSteps: 12,
  planStaleMonths: 12,      // a skill last used longer ago than this is one to use again
  planThin: 3,              // fewer entries than this is thin proof
  planQuietDays: 14,        // no entry for this long: a step to write one
  planTicks: 100,

  prepareSkills: 12, prepareDuties: 8, prepareEvidence: 3,
  prepNote: 2000, prepNotes: 60,

  notes: 100,               // notifications kept
  notesPage: 50,
  noteDays: 90,             // then one deletes itself

  supportText: 4000,
  supportPerDay: 20,
  supportPage: 200,         // the newest messages given back

  resumeDocs: 20,           // resume documents one person may keep
  resumeDocBytes: 200 * 1024,   // one document, as JSON
  resumeDocDepth: 12, resumeDocNodes: 20000, resumeDocKey: 100,
  resumePhoto: 60000,       // the photo inside one, as text (the app keeps to the same: data/resume-layout.ts)
  resumeMark: 16000, resumeMarks: 30,   // one small icon of a company or a site inside it, as text, and how many (the same file)
  resumeDocSavesPerDay: 1000,

  files: 300,               // files one person may keep, pending ones counted
  fileBytes: 200 * 1024 * 1024,   // and their size in all
  fileBytesFor: { "project-image": 5 * 1024 * 1024, avatar: 2 * 1024 * 1024, "page-cover": 5 * 1024 * 1024, document: 10 * 1024 * 1024 },
  fileName: 120,
  fileStartsPerDay: 100,
  fileUrlSeconds: 300,      // how long a signed address works; the narrowed sign-in behind it lives at least this much longer
  filePendingMs: 60 * 60 * 1000,   // an upload asked for and never confirmed is removed after this
  fileMs: 5000,             // one look at, or removal of, a stored object

  projectRole: 100, projectSummary: 300, projectHighlights: 12, projectHighlight: 300, projectOutcome: 1000,
  projectLinks: 8, projectLinkLabel: 40, projectImages: 12, projectCaption: 200, projectTeam: 10000,
  projectFeatures: 12, projectFeature: 200, projectStory: 1000,   // the problem, and what was learned
  projectLatest: 5,         // entries given back with one project
  prepareStories: 4, projectResults: 6, resultLabel: 80, resultFigure: 40, resultHow: 200,   // what it changed, in figures
  // the plan of a project (project-plan.mjs) and ideas for one (ideas.mjs)
  projectTasks: 100, tasks: 1000,   // cards on one plan, and in all of them
  taskTitle: 200, taskProblem: 300, taskNote: 1000, taskPictures: 4, taskEntries: 10,
  projectIdeas: 6, ideasNoted: 200,
  profileIndustries: 5,

  askQuotes: 30,
  askFollowUps: 5,

  // saved chats with the log (chats.mjs). The first three hold only while plans are not counted (plan-limits.mjs has them for each plan).
  chats: 50, chatMessages: 100, chatDays: 180,
  chatTitle: 80, chatQuestion: 500,
  chatSources: 6,           // entries shown under one answer
  chatHistory: 6,           // questions before this one that are read to understand it
  chatPage: 30,             // questions in one answer of `GET chat`
  chatGraceDays: 30,        // the notice a chat gets on a smaller plan
  chatRowsAtOnce: 25,
  chatMs: 4000,             // how long one call may spend giving rows a new date; the next one goes on

  // practice interviews (interview.mjs). How many days one is kept follows the plan's `chatDays`.
  interviews: 10, interviewsPerDay: 5, interviewAnswer: 3000, interviewAnswersPerDay: 60,

  personEveryMs: 60 * 60 * 1000,   // how often opening the app is written on the person's row
  personMs: 2000,           // and how long that may take before the answer goes without it
  seenDays: 60, seenVisitors: 20,
  signalsPerDay: 500,       // batches of journey steps from one person

  goals: 30, goalTitle: 120, goalWhy: 1000, goalSteps: 60, goalStep: 200, goalSkills: 10, goalRole: 120, goalPhases: 8, goalPhase: 60, goalStepNote: 500,

  skillNote: 600, skillsIgnored: 200,
  evidenceLine: 300, evidenceLines: 5, evidenceProjects: 8, evidenceFound: 30,   // what the log says about each skill (skills.mjs)
  applyAnswers: 30, applyQuestion: 300, applyAnswer: 2000,   // application details (apply.mjs)
  pays: 40, payMost: 1e12, payFound: 10, payNote: 600, payPoints: 8,   // pay (pay.mjs)
  strengths: 40, strengthTitle: 120, strengthText: 1000, strengthSkills: 10, strengthProof: 8,
  upskill: 60, upskillName: 120, upskillReasons: 20, upskillReason: 300, upskillSteps: 40, upskillTopics: 80, upskillLine: 200, upskillLinks: 10, upskillProvider: 120,
  upskillPractice: 200, upskillNotes: 4000, upskillIdeas: 20,

  // the project board (projectboard.mjs, listings.mjs). The amounts of a boost are in boost-rules.mjs
  listings: 10, listingsPerDay: 20, listingName: 60, listingLine: 140, listingLink: 300, listingTech: 5, listingTechLength: 30,
  boardSeconds: 60,         // the board is read again at most this often
  boardRead: 1000, boardCards: 200,   // cards read, and cards shown
  seenAtOnce: 50,           // cards in one report of what was on the screen
  seenBoardPerDay: 300, seenAppPerDay: 20, seenClicksPerDay: 60,   // cards one visitor is counted for in a day, each of them once

  // other tools: the sign-in we run for them, API keys, a person's own apps (grants.mjs, clients.mjs)
  oauthBytes: 8 * 1024,     // one request to register, token or revoke
  accessSeconds: 3600,      // an access token
  refreshSeconds: 60 * 86400,   // a refresh token, counted again from each use
  codeSeconds: 90,          // the one-time code
  graceSeconds: 60,         // how long the refresh token before the last one still answers, for a tool that asks again
  liveTokens: 8,            // access tokens at once on one connection; one more ends the oldest
  tokensPerDay: 2000,       // renewed, or made for an app itself, per person
  connections: 40, apiKeys: 10, devApps: 5,
  consentsPerDay: 60, keysPerDay: 20, devAppsPerDay: 20, clientDocsPerDay: 100,
  keyDays: 3650, clientName: 60,
  redirectUris: 8, redirectLength: 300, clientId: 4000, stateLength: 2000,
  clientDocBytes: 16 * 1024, clientDocMs: 4000,   // a public document about a client
};
