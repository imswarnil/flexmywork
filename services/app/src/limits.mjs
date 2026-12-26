// Every limit of the app API, in one place. Each keeps one person from running up the bill and keeps
// the service fast for everyone else. Later these move to a LIMITS row per plan (docs/architecture.md).
export const LIMITS = {
  bodyBytes: 16 * 1024,     // one request
  bodyBytesFor: { job: 64 * 1024, resume: 200 * 1024, "resume-doc": 256 * 1024 },   // the routes that carry a page of text, or a resume document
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
  redirects: 3,
  pageText: 12000,          // characters of a page given back, and of a saved job
  jobTitle: 160, jobCompany: 120, jobPlace: 120, jobNotes: 2000,
  requirements: 40, requirementLength: 300,

  resumeText: 60000, resumeName: 120,
  applyCompanies: 20, applySkills: 100,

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

  folders: 50, docs: 500, folderName: 80, docName: 120, docNote: 1000,

  siteEntries: 30,          // log entries a person may put on their public page
  siteItems: 200,           // ids in one section's list
  publicPerMinute: 120,     // reads of public pages by one warm function
  publicCacheSeconds: 300,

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
  resumeDocSavesPerDay: 1000,

  files: 300,               // files one person may keep, pending ones counted
  fileBytes: 200 * 1024 * 1024,   // and their size in all
  fileBytesFor: { "project-image": 5 * 1024 * 1024, avatar: 2 * 1024 * 1024, document: 10 * 1024 * 1024 },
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

  goals: 30, goalTitle: 120, goalWhy: 1000, goalSteps: 20, goalStep: 200, goalSkills: 10,
};
