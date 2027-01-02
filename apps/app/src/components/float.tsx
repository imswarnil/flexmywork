// A short list under a box a person is typing in. On a phone it stands in the page, under the box. In the browser it lies over
// the page (float.web.tsx), so nothing moves while somebody types.
import type { ComponentRef, ReactNode, RefObject } from 'react';
import { View } from 'react-native';

export function Float({ children }: { /** The box it belongs to. */ under: RefObject<ComponentRef<typeof View> | null>; children: ReactNode }) {
  return <View>{children}</View>;
}
