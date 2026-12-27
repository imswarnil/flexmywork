// Where an entry belongs, for a signed-in person and for the made-up one: its saved project, the company
// that project is under, or a company alone. A project typed long ago as plain words has only its name.
import type { Company, Project } from '@/data/live';
import type { EntryDraft } from '@/data/repo';
import type { Entry } from '@/data/sample';

export type Place = { company?: Company; project?: Project; /** Words only, no saved project behind them. */ typed?: string };
export function placeOf(e: Entry, companies: Company[], projects: Project[]): Place {
  const project = e.projectId ? projects.find((p) => p.id === e.projectId) : e.project ? projects.find((p) => p.name === e.project) : undefined;
  const company = companies.find((c) => c.id === (project ? project.companyId : e.companyId));
  return { project, company, typed: project || e.projectId ? undefined : e.project || undefined };
}
/** The three fields always go together, so an undo puts all of them back. */
export const inProject = (p?: Project): Partial<EntryDraft> => ({ projectId: p?.id ?? '', project: p?.name ?? '', companyId: '' });
export const inCompany = (id = ''): Partial<EntryDraft> => ({ projectId: '', project: '', companyId: id });
