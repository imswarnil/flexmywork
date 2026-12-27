// The way in from a project: whether it is on the public board, and the page where that is changed.
import { useRouter } from 'expo-router';

import { Icon } from '@/components/icon';
import { Button, Card, Label, Row, T } from '@/components/ui';
import { useListings } from '@/data/boost';
import { config } from '@/lib/config';

import { StatePill } from './state';

export function BoostEntry({ project, hidden }: { project: { id: string }; /** It belongs to a confidential company, so it cannot be listed. */ hidden?: boolean }) {
  return config.self || hidden ? null : <Entry id={project.id} />;
}
/** The short way in, beside Edit at the top of a project. */
export function BoostButton({ project, hidden }: { project: { id: string }; hidden?: boolean }) {
  return config.self || hidden ? null : <Short id={project.id} />;
}
function Short({ id }: { id: string }) {
  const router = useRouter(), { on, listings } = useListings(), mine = listings.some((l) => l.project === id && l.state !== 'off');
  return on ? <Button quiet icon="zap" onPress={() => router.navigate({ pathname: '/boost', params: { project: id } })}>{mine ? 'Boost' : 'List and boost'}</Button> : null;
}
function Entry({ id }: { id: string }) {
  const router = useRouter();
  const { on, listings } = useListings(), mine = listings.find((l) => l.project === id && l.state !== 'off');
  if (!on) return null;
  return (
    <Card>
      <Row gap={6}><Icon name="trending-up" size={14} tone="soft" /><Label>Project board</Label>{mine && <StatePill listing={mine} />}</Row>
      <T size="sm" tone="soft">{mine?.standing?.place ? `Place ${mine.standing.place} on the public board this week.` : mine ? 'This project is put forward for the public board.' : 'Let people outside find this project. Listing it is free, and nothing shows before you send it in.'}</T>
      <Row><Button quiet icon="arrow-right" onPress={() => router.navigate({ pathname: '/boost', params: { project: id } })}>{mine ? 'Listing and boost' : 'List this project'}</Button></Row>
    </Card>
  );
}
