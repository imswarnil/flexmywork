// The large set of drawings (Material Community Icons) for skills and projects. Its list of names alone is 186 KB and its font over
// 1 MB, so both are fetched the first time a page shows a drawing, never on the way to signing in. Until then its place is kept empty.
// Everything else in the app uses the small set in `icon.tsx`.
import { Suspense, lazy, type ComponentProps } from 'react';
import { View } from 'react-native';

import type Drawings from '@expo/vector-icons/MaterialCommunityIcons';

const Set = lazy(() => import('@expo/vector-icons/MaterialCommunityIcons'));
export type DrawingName = ComponentProps<typeof Drawings>['name'];

export const Drawing = ({ name, size, color }: { name: DrawingName; size: number; color: string }) => (
  <Suspense fallback={<View style={{ width: size, height: size }} />}><Set name={name} size={size} color={color} aria-hidden /></Suspense>
);
