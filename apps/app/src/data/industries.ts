// The one list of industries, the same file the API reads. What a person typed before is kept; `industryOf` says which of the list it counts as.
import { INDUSTRIES, industryOf } from '../../../../services/app/src/industries.mjs';

export { INDUSTRIES, industryOf };
/** The industry a project counts under: its own, else its company's. */
export const projectIndustry = (p: { industry: string }, company?: { industry: string }) => industryOf(p.industry || company?.industry || '');
/** The ones that are really there, in the order of the list, then the ones people typed. */
export const presentIndustries = (all: string[]) => { const have = new Set(all.filter(Boolean)); return [...INDUSTRIES.filter((i) => have.has(i)), ...[...have].filter((i) => !INDUSTRIES.includes(i)).sort()]; };
