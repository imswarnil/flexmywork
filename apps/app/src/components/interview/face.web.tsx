// Who asks the questions: Flexa, sitting across from you. He is a drawing and never a person.
import { Flexa } from '@/components/flexa';

import type { FaceProps } from './face';

export function Face({ mood, size = 132 }: FaceProps) {
  return <Flexa mood={mood} size={size} />;
}
