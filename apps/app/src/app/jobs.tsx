// Applications: every job you are going for, from saved to offer. Finding them is on Discover and Dream companies; old links to those
// parts of this page still lead there.
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { Applications } from '@/components/jobs/applications';
import { JobWindows, Said, useBoard } from '@/components/jobs/board';
import { Button, Notice, Screen } from '@/components/ui';

/** The address of a page the person wants to save, from our browser extension. It is only filled in: they press to have it read. */
function linkGiven() {
  try {
    const link = new URLSearchParams(location.hash.slice(1)).get('link') ?? '';
    if (link) history.replaceState(history.state, '', location.pathname + location.search);
    return /^https:\/\/[^\s]{4,1500}$/.test(link) ? link : '';
  } catch { return ''; }
}

function Board({ add, job }: { add: boolean; job: string }) {
  const [link] = useState(linkGiven), b = useBoard({ adding: add || link ? 'By link' : null, link }), [open, setOpen] = useState(job);
  return (
    <Screen title="Applications" lede="Every job you are going for, from saved to offer." action={<Button icon="plus" onPress={() => b.setAdding('By link')}>Add a job</Button>}>
      <Said board={b} />
      {b.loading ? <Notice loading shape="cards">Opening your jobs.</Notice> : b.error ? <Notice error={b.error} onRetry={b.reload} />
        : <Applications jobs={b.jobs} fits={b.fits} icons={b.icons} open={open} setOpen={setOpen} onApply={b.apply} onDetails={() => b.setDetails(true)} onChange={b.putJob} onRemoved={b.dropJob} onAdd={() => b.setAdding('By link')} />}
      <JobWindows board={b} onJob={(one) => setOpen(one.id)} />
    </Screen>
  );
}

export default function Jobs() {
  const { view, add, job = '' } = useLocalSearchParams<{ view?: string; add?: string; job?: string }>();
  if (view === 'openings' || view === 'find') return <Redirect href={{ pathname: '/discover', params: view === 'find' ? { view: 'search' } : {} }} />;
  if (view === 'companies' || add === 'company') return <Redirect href={{ pathname: '/dream', params: add ? { add: '1' } : {} }} />;
  return <Board key={job} add={add === 'link'} job={job} />;
}
