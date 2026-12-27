// A signed-in person's companies, projects and skills, shared by the screens that list them and by
// the log composer, where an entry picks a project and skills. Loaded once after sign-in. On sample
// data (the sample and preview builds, a guest) it is empty and nothing is ever fetched: those
// screens read `sample.ts` instead.
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { track } from '@/lib/analytics';
import { messageOf } from '@/lib/api';
import { useLive, useSession } from '@/lib/session';

import { live, type Company, type Project, type ProjectDraft, type Skill, type SkillPatch } from './live';

type Work = {
  companies: Company[]; projects: Project[]; skills: Skill[];
  loading: boolean; failed: string | null; reload: () => void;
  /** Each answers null when it worked, or a plain line that says why it did not. */
  saveCompany: (c: Partial<Company>) => Promise<string | null>;
  removeCompany: (id: string) => Promise<string | null>;
  saveProject: (p: ProjectDraft) => Promise<string | null>;
  /** The same, answering the saved project (or a plain line that says why not). */
  putProject: (p: ProjectDraft) => Promise<Project | string>;
  /** The same for a company. */
  putCompany: (c: Partial<Company>) => Promise<Company | string>;
  /** Reads the icon of the company's site again, or takes it off. */
  companyIcon: (id: string, remove?: boolean) => Promise<Company | string>;
  removeProject: (id: string) => Promise<string | null>;
  saveSkill: (s: SkillPatch) => Promise<string | null>;
  removeSkill: (id: string) => Promise<string | null>;
  /** Made from the box you write in: answers the new one, or a plain line that says why not. */
  addCompany: (name: string) => Promise<Company | string>;
  addProject: (name: string, companyId?: string) => Promise<Project | string>;
  /** After a resume import made companies, projects and skills on the server. */
  merge: (companies: Company[], skills: Skill[], projects?: Project[]) => void;
};
const Ctx = createContext<Work | null>(null);

const byName = <T extends { name: string }>(all: T[]) => [...all].sort((a, b) => a.name.localeCompare(b.name));
const byStart = (all: Company[]) => [...all].sort((a, b) => (b.start || '').localeCompare(a.start || ''));
const put = <T extends { id: string }>(all: T[], one: T) => (all.some((x) => x.id === one.id) ? all.map((x) => (x.id === one.id ? one : x)) : [...all, one]);

export function WorkProvider({ children }: { children: ReactNode }) {
  const isLive = useLive();
  const session = useSession();
  const userId = isLive && session.status === 'in' ? session.user?.id : undefined;
  const [companies, setCompanies] = useState<Company[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [loading, setLoading] = useState(isLive);
  const [failed, setFailed] = useState<string | null>(null);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- forgetting one person's data when they sign out
    if (!userId) { setCompanies([]); setProjects([]); setSkills([]); setLoading(false); return; }
    let gone = false;
    setLoading(true);
    Promise.all([live.companies(), live.projects(), live.skills()]).then(
      ([c, p, s]) => { if (!gone) { setCompanies(byStart(c)); setProjects(byName(p)); setSkills(byName(s)); setFailed(null); setLoading(false); } },
      (e) => { if (!gone) { setFailed(messageOf(e)); setLoading(false); } },
    );
    return () => { gone = true; };
  }, [userId, tries]);

  const value = useMemo<Work>(() => {
    const done = () => null;
    return {
      companies, projects, skills, loading, failed,
      reload: () => setTries((n) => n + 1),
      saveCompany: (c) => live.saveCompany(c).then((one) => { setCompanies((all) => byStart(put(all, one))); track('company_saved', { is_new: !c.id }); return done(); }, messageOf),
      // The API keeps the company's projects and makes them side projects.
      removeCompany: (id) => live.removeCompany(id).then(() => { setCompanies((all) => all.filter((x) => x.id !== id)); setProjects((all) => all.map((p) => (p.companyId === id ? { ...p, companyId: undefined } : p))); track('company_removed'); return done(); }, messageOf),
      saveProject: (p) => live.saveProject(p).then((one) => { setProjects((all) => byName(put(all, one))); track('project_saved', { is_new: !p.id }); return done(); }, messageOf),
      // A project's technologies are added to the skills list by the API, so the list is read again.
      putProject: (p) => live.saveProject(p).then((one) => { setProjects((all) => byName(put(all, one))); track('project_saved', { is_new: !p.id }); if (p.tech) live.skills().then((s) => setSkills(byName(s)), () => {}); return one; }, messageOf),
      putCompany: (c) => live.saveCompany(c).then((one) => { setCompanies((all) => byStart(put(all, one))); track('company_saved', { is_new: !c.id }); return one; }, messageOf),
      companyIcon: (id, remove) => live.companyIcon(id, remove).then((one) => { setCompanies((all) => byStart(put(all, one))); return one; }, messageOf),
      removeProject: (id) => live.removeProject(id).then(() => { setProjects((all) => all.filter((x) => x.id !== id)); track('project_removed'); return done(); }, messageOf),
      saveSkill: (s) => live.saveSkill(s).then((one) => { track('skill_saved', { is_new: !skills.some((x) => x.id === one.id) }); setSkills((all) => byName(put(all, one))); return done(); }, messageOf),
      removeSkill: (id) => live.removeSkill(id).then(() => { setSkills((all) => all.filter((x) => x.id !== id)); track('skill_removed'); return done(); }, messageOf),
      addCompany: (name) => live.saveCompany({ name }).then((one) => { setCompanies((all) => byStart(put(all, one))); track('company_saved', { is_new: true }); return one; }, messageOf),
      addProject: (name, companyId) => live.saveProject({ name, companyId }).then((one) => { setProjects((all) => byName(put(all, one))); track('project_saved', { is_new: true }); return one; }, messageOf),
      merge: (c, s, p = []) => { setCompanies((all) => byStart(c.reduce(put, all))); setSkills((all) => byName(s.reduce(put, all))); setProjects((all) => byName(p.reduce(put, all))); },
    };
  }, [companies, projects, skills, loading, failed]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useWork() {
  const work = useContext(Ctx);
  if (!work) throw new Error('useWork needs WorkProvider');
  return work;
}
