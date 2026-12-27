// A practice interview for one saved job: set it up, answer in the room, then read what was in your answers. Opened from
// Prepare. `?job=` is the job, `?id=` a practice that was made before. Fixed rules ask and count; nothing is graded or made up.
import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { Review } from '@/components/interview/review';
import { Room } from '@/components/interview/room';
import { Setup } from '@/components/interview/setup';
import { useInterviews } from '@/components/interview/use-interviews';
import { Button, Notice, Screen } from '@/components/ui';
import type { Interview } from '@/data/interview';
import { useMore } from '@/data/more';
import { useLoad } from '@/data/use-load';
import { useVoice } from '@/lib/voice';

const LEDE = 'Say it aloud here first, so the real one is not the first time.';

export default function PracticeInterview() {
  const router = useRouter(), more = useMore(), interviews = useInterviews(), voice = useVoice(), here = useIsFocused();
  const params = useLocalSearchParams<{ job?: string; id?: string }>();
  const { data, loading, error, reload } = useLoad(async () => {
    const [jobs, resumes, past] = await Promise.all([more.prepJobs(), interviews.resumes(), interviews.list()]);
    return { jobs: jobs.filter((j) => j.status !== 'closed'), resumes, past };
  }, `${params.job ?? ''} ${params.id ?? ''}`);
  const [made, setMade] = useState<Interview | null>(null);   // the one just started is here already and is not asked for again
  const old = useLoad<Interview | null>(async () => (!params.id ? null : made?.id === params.id ? made : interviews.open(params.id)), params.id ?? '');
  const [sound, setSound] = useState(true);
  const [asking, setAsking] = useState<string[] | null>(null);   // the questions being asked now, or null for the review
  const one = params.id && old.data?.id === params.id ? old.data : null;

  const begin = (fresh: Interview) => { setMade(fresh); old.setData(fresh); setAsking(fresh.questions.map((q) => q.id)); router.setParams({ job: fresh.job.id, id: fresh.id }); };
  const leave = () => { setAsking(null); setMade(null); router.setParams({ id: undefined }); };
  const prepare = (job?: string) => router.navigate({ pathname: '/prepare', params: job ? { job } : {} });

  const job = data?.jobs.find((j) => j.id === params.job) ?? data?.jobs.find((j) => j.status === 'interview') ?? data?.jobs[0];
  const title = one ? [one.job.title, one.job.company].filter(Boolean).join(', ') : LEDE;
  return (
    <Screen title="Practice interview" lede={title} action={one && asking ? undefined : <Button quiet icon="arrow-left" onPress={() => (one ? leave() : prepare(job?.id))}>{one ? 'All practice' : 'Prepare'}</Button>}>
      {params.id && !one ? (old.error ? <Notice error={old.error} onRetry={leave} /> : <Notice loading>Opening your practice.</Notice>)
        : one && asking ? (
          <Room key={asking.join(' ')} interview={one} ids={asking} voice={voice} here={here} sound={sound && voice.supported} onSound={setSound} onDone={() => setAsking(null)}
            onAnswered={(q) => old.setData((was) => (was ? { ...was, questions: was.questions.map((x) => (x.id === q.id ? q : x)) } : was))} />
        ) : one ? <Review interview={one} onAgain={setAsking} onNew={leave} onPrepare={() => prepare(one.job.id)} />
          : loading && !data ? <Notice loading>Loading your saved jobs.</Notice>
            : !data ? <Notice error={error ?? 'Something went wrong. Try again.'} onRetry={reload} />
              : !job ? <Notice icon="briefcase" title="Save a job first." action={<Button icon="briefcase" onPress={() => prepare()}>Open Prepare</Button>}>A practice interview is about a job you saved.</Notice>
                : <Setup jobs={data.jobs} job={job} resumes={data.resumes} past={data.past} voice={{ supported: voice.supported, on: sound }} onVoice={setSound}
                  onJob={(id) => router.setParams({ job: id })} onStart={begin} onOpen={(id) => router.setParams({ id })} onRemoved={reload} />}
    </Screen>
  );
}
