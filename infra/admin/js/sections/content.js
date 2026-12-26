// Roadmap and Changelog: two pages over one stored thing. The work is in people/roadmap.js and people/changelog.js.
import { roadmap } from './people/roadmap.js';
import { changelog } from './people/changelog.js';

export const roadmapSection = { id: 'roadmap', title: 'Roadmap', lede: 'What we plan, build and test, with the votes on each.', commands: [['Add a roadmap card', 'New card', 'plus']], load: roadmap };
export const changelogSection = { id: 'changelog', title: 'Changelog', lede: 'What shipped, by date. A card marked done lands here by itself.', commands: [['Write a changelog entry', 'New entry', 'edit']], load: changelog };
