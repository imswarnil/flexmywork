// How an entry often begins, for somebody who has only typed the first letters, or nothing yet. Each is a way to say it, never what
// happened: that stands as a blank only they can fill. Their own ways to begin come first (`ghostFor`, `startsFor` in finish.ts).
// The first four of a kind are shown in the empty box.
export const PHRASES: Record<'worked' | 'learned' | 'challenge', string[]> = {
  worked: [
    'Finished [what]', 'Fixed [what]', 'Met [who] about [what]', 'Helped [who] with [what]',
    'Reviewed [what]', 'Wrote [what]', 'Built [what]', 'Planned [what] with [who]', 'Presented [what] to [who]', 'Shipped [what]', 'Launched [what]', 'Improved [what]', 'Designed [what]', 'Tested [what]',
    'Set up [what]', 'Moved [what] to [where]', 'Updated [what]', 'Released [what]', 'Solved [what]', 'Interviewed [who] for [what]', 'Trained [who] on [what]', 'Automated [what]', 'Documented [what]',
    'Researched [what]', 'Prepared [what] for [who]', 'Organised [what]', 'Agreed with [who] on [what]', 'Delivered [what] to [who]', 'Analysed [what]', 'Closed [what]', 'Decided [what]', 'Started [what]',
    'Talked to [who] about [what]', 'Answered [who] about [what]', 'Removed [what]', 'Reduced [what]', 'Led [what]', 'Supported [who] with [what]', 'Negotiated [what] with [who]', 'Proposed [what]', 'Tracked down [what]',
  ],
  learned: [
    'Learned how to [do what]', 'Read about [what]', 'Took a course on [what]', 'Found out that [what]',
    'Watched a talk on [what]', 'Practised [what]', 'Tried [what]', 'Understood why [what]', 'Studied [what]', 'Asked [who] about [what]',
  ],
  challenge: [
    'Got stuck on [what]', 'The hard part was [what]', 'We disagreed about [what]', 'Missed [what]',
    'Struggled with [what]', 'Had too little time for [what]', 'Lost time on [what]', 'A customer was unhappy about [what]', 'Something broke: [what]',
  ],
};
