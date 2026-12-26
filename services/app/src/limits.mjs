// Every limit of the app API, in one place. Each keeps one person from running up the bill and keeps
// the service fast for everyone else. Later these move to a LIMITS row per plan (docs/architecture.md).
export const LIMITS = {
  bodyBytes: 16 * 1024,     // one request
  bodyBytesFor: { job: 64 * 1024, resume: 200 * 1024, "import-read": 200 * 1024, "import-save": 600 * 1024, "resume-doc": 256 * 1024, site: 48 * 1024 },   // the routes that carry a page of text, or a resume document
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
  pageText: 12000,          // characters of a page given back, and of a saved job
  jobTitle: 160, jobCompany: 120, jobPlace: 120, jobNotes: 2000,
  requirements: 40, requirementLength: 300,

  resumeText: 60000, resumeName: 120,
  applyCompanies: 20, applySkills: 100,
  importEntries: 400, importJobs: 40, importProjects: 60, importSkills: 150,   // what one confirmed import may hold; its entries are not counted in entriesPerDay
  importsPerDay: 10, importReadsPerDay: 40,
  languages: 20, language: 60, certificates: 40, certificate: 200,

  embedsPerDay: 300,        // calls to the embedding model: entries saved and edited, searches, reindex
  embedMs: 2500,            // one call; past this the entry is simply filled in later
  embedText: 4000,
  reindex: 25,              // entries filled by one call to reindex,
  reindexMs: 8000,          // or as many as fit in this time
  searchesPerDay: 200,
  searchQuery: 200,
  searchScan: 3000,         // the newest entries a search looks through
  searchLimit: 50,
  searchMinCosine: 0.2,     // below this, likeness of meaning alone does not make a result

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
  opensPerVisitor: 600,     // times a day one visitor may open a talk by its link
  talkMessages: 60,         // in one talk, both sides together (one row holds it)
  talks: 500,               // given back to the person, newest activity first
  talkDays: 365,            // without activity, then a talk deletes itself
  blockAddressDays: 30,     // how long the scrambled network address of a blocked sender is refused
  repliesPerDay: 100,
  mailsPerTalk: 10, mailsPerDay: 20, mailEveryMs: 30 * 60 * 1000,   // "there is an answer" emails

  watches: 20, watchCompany: 120, watchTitles: 10, watchTitle: 80, watchKeywords: 20, watchKeyword: 40,
  watchFindings: 100,       // openings kept on one watch
  watchChecksPerDay: 10,    // career pages read per person per day
  watchMatch: 50,           // a score from here up is a match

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
  projectLatest: 5,         // entries given back with one project

  askQuotes: 30,
  askFollowUps: 5,

  personEveryMs: 60 * 60 * 1000,   // how often opening the app is written on the person's row
  personMs: 2000,           // and how long that may take before the answer goes without it
  seenDays: 60, seenVisitors: 20,
  signalsPerDay: 500,       // batches of journey steps from one person

  goals: 30, goalTitle: 120, goalWhy: 1000, goalSteps: 20, goalStep: 200, goalSkills: 10,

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
