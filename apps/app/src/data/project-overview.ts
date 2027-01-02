// What a person's projects look like together, and what is worth telling next about them: fixed rules over what is saved.
import type { Project } from './live';

export type Tell = { id: string; projectId: string; icon: 'trending-up' | 'activity' | 'help-circle' | 'award'; title: string; note: string; /** The part of the form it is about; none: the page of the project. */ part?: 'outcome' | 'problem' | 'links' };
/** `quiet`: for each project with entries, how many days ago the newest was. */
export function worthTelling(projects: Project[], quiet: Map<string, number>, most = 4): Tell[] {
  const out: (Tell & { rank: number })[] = [];
  for (const p of projects) {
    const told = p.results.length > 0 || !!p.outcome.trim(), id = p.id, days = quiet.get(id);
    if (p.status === 'shipped' && !told) out.push({ rank: 0, id: `outcome ${id}`, projectId: id, icon: 'trending-up', title: `Say what came of ${p.name}`, note: 'Finished, and nothing says yet what it changed.', part: 'outcome' });
    else if (p.status === 'building' && (days === undefined || days >= 30)) out.push({ rank: 1, id: `quiet ${id}`, projectId: id, icon: 'activity', title: `Is ${p.name} still going?`, note: days === undefined ? 'No entry of your log is under it yet.' : `Its last entry is ${days} days old. Log the latest, or mark it finished.` });
    else if (p.status !== 'idea' && !p.problem.trim()) out.push({ rank: 2, id: `problem ${id}`, projectId: id, icon: 'help-circle', title: `Say why ${p.name} was needed`, note: 'One line on the problem makes the rest easy to follow.', part: 'problem' });
    else if (!p.tech.length && p.status !== 'idea') out.push({ rank: 3, id: `skills ${id}`, projectId: id, icon: 'award', title: `Name the skills of ${p.name}`, note: 'Then it counts for the jobs that ask for them.', part: 'links' });
  }
  return out.sort((a, b) => a.rank - b.rank || a.title.localeCompare(b.title)).slice(0, most).map(({ rank: _rank, ...t }) => t);
}
