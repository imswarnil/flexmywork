// The guides: one entry per page in src/pages/guides/. The hub page, the footer, the "more guides" list,
// the Article data and the two files for AI assistants all read this list.
// `title` is the page's <title> (about 50 to 60 characters), `description` its summary (140 to 160).
// Change `updated` (a date) whenever a guide's text changes: the sitemap and the Article data use it.
export type Guide = { slug: string; name: string; heading: string; title: string; description: string; icon: string; published: string; updated: string };
export const guides: Guide[] = [
  {
    slug: 'work-log', name: 'What is a work log', icon: 'note',
    heading: 'What is a work log, and how do you keep one?',
    title: 'What is a work log? How to keep one in a minute a day',
    description: 'A work log is a dated list of what you did at work. See what to write, how to keep it going in a minute a day, and a plain template you can copy.',
    published: '2026-12-25', updated: '2026-12-25',
  },
  {
    slug: 'brag-document-template', name: 'Brag document template', icon: 'doc',
    heading: 'A brag document template you can copy',
    title: 'Brag document template: what to write and how to keep it',
    description: 'A brag document is a running list of what you got done at work. Copy this plain template, see a filled-in example, and learn how to keep it true.',
    published: '2026-12-25', updated: '2026-12-25',
  },
  {
    slug: 'resume-from-real-work', name: 'A resume from real work', icon: 'check',
    heading: 'How to write a resume from what you really did',
    title: 'How to write a resume from what you really did at work',
    description: 'Write resume bullets from work you actually did, with no made-up lines. A method that starts from your notes, a bullet pattern, and before and after examples.',
    published: '2026-12-25', updated: '2026-12-25',
  },
  {
    slug: 'performance-review-prep', name: 'Performance review prep', icon: 'chat',
    heading: 'How to prepare for a performance review from a work log',
    title: 'How to prepare for a performance review from a work log',
    description: 'Prepare your self review from a record, not from memory. How to read a year of work out of a log, group it by goal and write it up, with a template.',
    published: '2026-12-25', updated: '2026-12-25',
  },
  {
    slug: 'work-log-examples', name: 'Work log examples', icon: 'folder',
    heading: 'Work log examples for six kinds of job',
    title: 'Work log examples: sample entries for six kinds of job',
    description: 'Sample work log entries for a software engineer, designer, product manager, marketer, support agent and teacher, and what makes an entry useful later.',
    published: '2026-12-25', updated: '2026-12-25',
  },
];
export const guide = (slug: string) => guides.find((g) => g.slug === slug)!;
