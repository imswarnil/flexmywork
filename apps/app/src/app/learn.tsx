import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { Button, Card, Check, Label, Progress, Row, Screen, Split, T , soonInLive } from '@/components/ui';
import { Brand } from '@/constants/theme';
import { PERSON, SKILLS, STRONG } from '@/data/sample';

function Learn() {
  const router = useRouter();
  const max = Math.max(...STRONG.map((s) => s[1]));
  return (
    <Screen title="What to learn next" lede="The gap between what your log shows and the job you want." action={<Button iconAfter="arrow-right" onPress={() => router.navigate('/goals')}>Your goals</Button>}>
      <Split
        side={<>
          <Card><Label>Your goal</Label><T size="lg" bold>{PERSON.goal}</T><T size="sm" tone="soft">Set from the jobs you matched.</T></Card>
          <Card>
            <Label>What your log already shows</Label>
            {STRONG.map(([name, n]) => (
              <View key={name} style={{ gap: 5 }}>
                <Row style={{ justifyContent: 'space-between' }}><T size="sm">{name}</T><T size="xs" tone="soft">{n} entries</T></Row>
                <Progress value={n / max} color={Brand.orange} />
              </View>
            ))}
          </Card>
        </>}>
        {SKILLS.map((s) => (
          <Card key={s.name}>
            <Row style={{ justifyContent: 'space-between' }}><T size="lg" bold>{s.name}</T><T size="sm" tone="soft">{s.done} of {s.of} steps</T></Row>
            <T size="sm" tone="soft">Why: {s.why}</T>
            <Progress value={s.done / s.of} />
            {s.steps.map((step, i) => <Check key={step} done={i < s.done}>{step}</Check>)}
          </Card>
        ))}
      </Split>
    </Screen>
  );
}

// No backend for this page yet: a signed-in person sees "Coming soon", never the sample person.
export default soonInLive(Learn, 'What to learn next');
