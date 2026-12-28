// The guides (/guides): short pages that help whether or not somebody uses Flexmywork. Plain text, one list. No figures we do not
// have a source for, no quotes. A new one needs only its entry here: the page, the list, the sitemap and llms.txt follow.
export type Part = { h: string; p?: string[]; list?: string[]; copy?: string };
export type Guide = { slug: string; title: string; heading: string; description: string; lede: string; icon: string; updated: string; parts: Part[] };

export const guides: Guide[] = [
  {
    slug: 'brag-document', icon: 'note', updated: '2026-12-28',
    title: 'How to keep a brag document, with a template to copy', heading: 'How to keep a brag document.',
    description: 'A brag document is a running list of the work you did. What to write, how often, a template to copy, and how to keep it going past the second week.',
    lede: 'A running list of what you did at work, kept while you still remember it. Here is what goes in, a template, and how not to give up on it.',
    parts: [
      { h: 'What it is for', p: ['Three moments ask you to describe months of work from memory: a performance review, a promotion talk and a resume. Memory keeps the last few weeks and the biggest project. The rest is gone, and it is often the better proof.', 'A brag document is the list you open at that moment. Nobody else has to read it.'] },
      { h: 'What to write', list: ['What you did, starting with a verb: fixed, shipped, wrote, decided, taught.', 'What changed because of it. A number if you have one, and only then.', 'Who it was for, or who you did it with.', 'The day. A dated line is worth more than a polished one.', 'A link to the proof: the ticket, the document, the message that said thanks.'] },
      { h: 'Small things count', p: ['People write down launches and leave out the rest. Write down the reviews you did, the person you helped to settle in, the meeting you ended early, the decision not to build something. In a year these show a pattern that no single launch does.'] },
      { h: 'The template', copy: '28 Dec 2026\n- Did: Moved the monthly report to the new export.\n- Changed: It now runs in 6 seconds. It took 40.\n- For: The finance team.\n- Proof: link to the ticket\n\nThis month\n- One thing I am proud of:\n- One thing I learned:\n- Someone I helped, and how:' },
      { h: 'How to keep going', list: ['Write one line, not five. A line you write beats a page you plan to.', 'Tie it to something that already happens: closing the laptop, the end of the stand-up.', 'Put a reminder in your own calendar, at that moment.', 'Missed a week? Write down the three things you remember and go on. A log with holes is still a log.', 'Read it back once a month. That is when it starts to pay.'] },
      { h: 'What to leave out', p: ['Passwords and keys, customers\' personal details, and anything your contract says must not leave the company. Write "a large retail customer", not the name. If in doubt, keep the outcome and drop the detail.'] },
    ],
  },
  {
    slug: 'work-log-template', icon: 'doc', updated: '2026-12-28',
    title: 'A daily work log template that takes one minute', heading: 'A daily work log that takes one minute.',
    description: 'A plain daily work log template you can copy, with examples for engineers, designers, marketers and support teams, and how to use it at review time.',
    lede: 'One line a day is enough. Copy the template, look at the examples for your kind of work, and stop there.',
    parts: [
      { h: 'The one-minute version', p: ['At the end of the day, finish one of these sentences. That is the whole method.'], copy: 'Today I finished ...\nToday I fixed ...\nToday I helped ... with ...\nToday I found out that ...\nToday I decided ... because ...' },
      { h: 'Good and better', list: ['"Worked on the report" says you were there. "Fixed the report that failed on large files" says what you did.', '"Many meetings" is a mood. "Got three teams to agree on one launch date" is work.', '"Learned SQL" is a wish. "Wrote my first window function, for the weekly sales table" is proof.'] },
      { h: 'Examples by kind of work', list: ['Engineering: Found the slow query behind the order list and added an index. The page opens at once now.', 'Design: Tested the new form with four people. Two missed the button, so I moved it.', 'Marketing: Rewrote the welcome email. Will compare the replies in two weeks.', 'Support: Wrote down the answer to the question we get most, so the team can paste it.', 'Management: Gave Sam the lead on the migration and agreed on what done looks like.', 'Sales operations: Cleaned up the lead fields, so the Monday report no longer needs fixing by hand.'] },
      { h: 'If you do it once a week', p: ['Every day is easier to remember and every week is easier to keep. If you choose the week, use the days as a prompt.'], copy: 'Monday\n-\n\nTuesday\n-\n\nWednesday\n-\n\nThursday\n-\n\nFriday\n-' },
      { h: 'What it turns into', p: ['Before a review, read the last six months and mark ten lines. Before you change jobs, mark the lines that fit the new role. Both take an hour with a log and a weekend without one.'] },
    ],
  },
  {
    slug: 'self-review', icon: 'check', updated: '2026-12-28',
    title: 'How to write a self-review from what you really did', heading: 'How to write a self-review.',
    description: 'Write your performance self-review from your own notes: gather the proof, choose what matters, say it plainly. With a structure to copy and what to avoid.',
    lede: 'Gather first, choose second, write last. Most people begin with the writing, which is why it hurts.',
    parts: [
      { h: 'Gather, before you write a word', p: ['Go through your log. If you have none, go through your calendar, your sent mail, closed tickets and merged work, month by month. Write one plain line for each thing. Do not judge them yet.'] },
      { h: 'Choose five to eight', list: ['Which of these did your team or your customers notice?', 'Which match what you were asked to do this year?', 'Which show something you could not do a year ago?', 'Which did you do for others, without being asked?'] },
      { h: 'Say each one the same way', p: ['What was the problem, what did you do, what changed. If there is a number, use the real one. If there is none, say what people can do now that they could not do before. Never guess a number: one that falls apart takes the others with it.'], copy: 'Problem: The monthly report failed for our largest customers.\nWhat I did: Moved it to the new export and tested it with their files.\nWhat changed: It finishes in seconds, and support no longer runs it by hand.' },
      { h: 'The part about what went wrong', p: ['Pick one real thing. Say what happened, what you changed and how it went the next time. It is the part a manager believes, and it makes them believe the rest.'] },
      { h: 'A structure to copy', copy: 'What I was asked to do\n-\n\nWhat I did about it (five to eight, the most important first)\n-\n\nWhat I did for others\n-\n\nWhat did not go well, and what I changed\n-\n\nWhat I want to do next, and what I need for it\n-' },
      { h: 'Before you send it', list: ['Say "I" for what you did and "we" for what the team did.', 'Take out words like "successfully" and "various". They add nothing.', 'Check names and numbers against your notes.', 'Read it out loud once.'] },
    ],
  },
];
