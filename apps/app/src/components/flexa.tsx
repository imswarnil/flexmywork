// Flexa on phones: not drawn yet. His drawing is an SVG, and the phone apps have no SVG library until
// their first store build. The web has him (flexa.web.tsx); here his place stays empty.
import type { FlexaMood } from './flexa-drawing';

export function Flexa(_: { mood?: FlexaMood; size?: number; still?: boolean }) {
  return null;
}
