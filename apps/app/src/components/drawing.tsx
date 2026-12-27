// The drawings for skills and projects: the ones we name, cut from Material Community Icons (Apache 2.0) by scripts/drawing-font.mjs.
// The whole set is 1.3 MB, which nobody should wait for. After naming a new drawing, run that script (a test says so when it was forgotten).
// Everything else in the app uses the small set in `icon.tsx`.
import createIconSet from '@expo/vector-icons/createIconSet';
import type Drawings from '@expo/vector-icons/MaterialCommunityIcons';
import type { ComponentProps } from 'react';

import names from '../../assets/drawings/drawings.json';

const Cut = createIconSet(names, 'drawings', require('../../assets/drawings/drawings.ttf'));
export type DrawingName = ComponentProps<typeof Drawings>['name'];

export const Drawing = ({ name, size, color }: { name: DrawingName; size: number; color: string }) => <Cut name={name as keyof typeof names} size={size} color={color} aria-hidden />;
