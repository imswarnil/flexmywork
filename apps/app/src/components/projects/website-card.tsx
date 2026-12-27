// "Add to my website": puts one project on the person's public page, or takes it off.
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { Icon } from '@/components/icon';
import { Button, Card, Label, Row, T, Warn } from '@/components/ui';
import { siteApi, type Site, type SiteAnswer } from '@/components/website/site';
import type { Project } from '@/data/live';
import { useWorkData } from '@/data/next';
import { lineOf } from '@/data/use-load';
import { track } from '@/lib/analytics';

/** What visitors see now: with a draft waiting, that is not what the editor holds. */
const seen = (a: SiteAnswer): Site => (a.live ? { ...a.site, ...a.live } : a.site);

export function WebsiteCard({ project, hidden }: { project: Project; hidden: boolean }) {
  const work = useWorkData();
  const router = useRouter();
  const [site, setSite] = useState<Site | null>(null);
  const [guestOn, setGuestOn] = useState(true);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    if (!work.live) return;
    let gone = false;
    siteApi.load().then((a) => { if (!gone) setSite(seen(a)); }, (e) => { if (!gone) setProblem(lineOf(e)); });
    return () => { gone = true; };
  }, [work.live]);
  const pick = site?.sections.projects;
  const on = work.live ? !!pick && pick.show && (pick.items === 'all' || pick.items.includes(project.id)) : guestOn;
  const flip = async () => {
    if (!work.live) { setGuestOn(!on); track('project_added_to_website', { on: !on }); return; }
    if (!pick) return;
    setBusy(true); setProblem(null);
    try { setSite(seen(await siteApi.project(project.id, !on))); track('project_added_to_website', { on: !on }); }
    catch (e) { setProblem(lineOf(e)); }
    setBusy(false);
  };
  return (
    <Card>
      <Row gap={6}><Icon name="globe" size={14} tone="soft" /><Label>Your website</Label></Row>
      {hidden ? <T size="sm" tone="soft">This project belongs to a confidential company. On your website it is only ever written as a project at that company, without its name, pictures or links.</T>
        : <T size="sm" tone="soft">{on ? 'This project is on your public page.' : 'This project is not on your public page.'}{work.live && site && !site.published ? ' The page itself is not published yet.' : ''}</T>}
      {problem && <Warn>{problem}</Warn>}
      <Row>
        <Button quiet={on} icon={on ? 'eye-off' : 'plus'} disabled={busy || (work.live && !site)} onPress={flip}>{on ? 'Take it off my website' : 'Add to my website'}</Button>
        <Button quiet icon="arrow-right" onPress={() => router.navigate('/website')}>Open Website</Button>
      </Row>
      {!work.live && <T size="xs" tone="soft">Guest mode: nothing is published.</T>}
    </Card>
  );
}
