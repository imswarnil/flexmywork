// Flexa on the web: his real drawing, with his moods and motion from src/flexa.css (which stops all
// motion for people who ask for less). He is decoration: screen readers skip him. He is never
// recoloured: on a dark page he stands on a round patch of paper so his ink outline still reads.
import '@/flexa.css';
import './flexa-still.css';

import { createElement } from 'react';

import { useAppearance } from '@/lib/appearance';

import { FLEXA_SVG, FLEXA_VIEWBOX, type FlexaMood } from './flexa-drawing';

export function Flexa({ mood = 'idle', size = 96, still }: { mood?: FlexaMood; size?: number; /** As an icon: he does not move. */ still?: boolean }) {
  const dark = useAppearance().scheme === 'dark';
  const him = createElement('div', { 'data-flexa': '', 'data-mood': mood, ...(still ? { 'data-still': '' } : {}), 'aria-hidden': true, style: { width: size, height: size * 1.1, flexShrink: 0 } },
    createElement('svg', { className: 'flexa', viewBox: FLEXA_VIEWBOX, dangerouslySetInnerHTML: { __html: FLEXA_SVG } }));
  if (!dark) return him;
  const plate = size * 1.5;
  return createElement('div', { 'aria-hidden': true, style: { width: plate, height: plate, borderRadius: '50%', background: '#f6f4ee', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 } }, him);
}
