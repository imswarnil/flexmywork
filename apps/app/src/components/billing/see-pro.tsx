// "A larger plan has more": one quiet line under a message that a limit of the plan was met, and nothing anywhere
// else. It shows only for a line the server sent for that reason (lib/api, `isPlanLine`), so a page can put it
// under any problem it shows.
import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { isPlanLine } from '@/lib/api';

import { More } from '../ui';

export function SeePro({ when }: { when: unknown }) {
  const router = useRouter();
  if (!isPlanLine(when)) return null;
  return <View><More onPress={() => router.navigate('/plan-billing')}>See your plan and what the others have</More></View>;
}
