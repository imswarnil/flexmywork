// A page that is made but not released yet (`state: 'soon'` in constants/tabs.ts): what it will do, and where to go instead.
import { useRouter } from 'expo-router';

import { Notice, Button, Outside, Row, Screen } from '@/components/ui';
import type { Page } from '@/constants/tabs';
import { config } from '@/lib/config';

export function ComingSoon({ page }: { page: Page }) {
  const router = useRouter();
  return (
    <Screen title={page.label} lede="Coming soon.">
      <Notice flexa="idle" title={page.will ?? 'This page is on its way.'} action={<Row><Button icon="edit-3" onPress={() => router.navigate('/log')}>Write in your log</Button><Outside href={`${config.site}/roadmap`}>See what comes next</Outside></Row>}>What you write now will be there when it opens.</Notice>
    </Screen>
  );
}
