// Every limit of the app API, in one place. Each keeps one person from running up the bill and keeps
// the service fast for everyone else. Later these move to a LIMITS row per plan (docs/architecture.md).
export const LIMITS = {
  bodyBytes: 16 * 1024,     // one request
  bodyBytesFor: { job: 64 * 1024, resume: 200 * 1024 },   // the two routes that carry a page of text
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
};
