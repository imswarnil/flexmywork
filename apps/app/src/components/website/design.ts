// The design of a public page as the Website tab works with it: what may be chosen, in plain words, and small
// functions that change one thing. The lists and the check are the API's own file (services/app/src/sitefile.mjs),
// so the app cannot offer something the API would refuse.
import { CHOICES, COLUMNS, contrast, readSiteFile, SECTION, STYLES, TOP, writeSiteFile } from '../../../../../services/app/src/sitefile.mjs';

import type { Site, SiteAccent, SiteFont, SitePart } from './site';
import { swatch, type SiteTheme } from './themes';

export type Colours = { accent?: string; background?: string; text?: string };
export type SectionLook = { show?: false; width?: string; background?: string; title?: string; columns?: number; beside?: boolean };
export type Design = {
  variation?: string; mode?: string; headings?: string; text?: string; size?: string; corners?: string; space?: string; width?: string; menu?: string;
  colours?: Colours; dark?: Colours; top?: { layout?: string; picture?: string }; sections?: Partial<Record<SitePart, SectionLook>>;
};
/** Everything a site file says. */
export type Look = { theme: SiteTheme; accent: SiteAccent; font: SiteFont; order: SitePart[]; design: Design };
export type Line = { line: number; text: string };
export const lookOf = ({ theme, accent, font, order, design }: Site): Look => ({ theme, accent, font, order, design });

export const variations = (theme: SiteTheme): string[] => (STYLES as Record<string, string[]>)[theme];
export const columnsOf = (part: SitePart): number => (COLUMNS as Partial<Record<SitePart, number>>)[part] ?? 0;
export const readLook = (text: string) => readSiteFile(text) as { look: Look | null; problems: Line[]; notes: Line[] };
export const writeLook = (look: Look, json: boolean, off: string[]): string => writeSiteFile(look, { json, off } as Parameters<typeof writeSiteFile>[1]);

/** What a choice is called on the screen, where its own name would not say it. */
const SAYS: Record<string, string> = {
  auto: 'As the reader’s screen', light: 'Light', dark: 'Dark', theme: 'As the theme', grotesk: 'Bricolage', sans: 'Inter', space: 'Space Grotesk', serif: 'Fraunces', book: 'Garamond', mono: 'JetBrains Mono', plex: 'IBM Plex', source: 'Source Sans', lora: 'Lora',
  normal: 'Normal', small: 'Small', large: 'Large', square: 'Square', soft: 'Soft', round: 'Round', tight: 'Close', roomy: 'Open', narrow: 'Narrow', wide: 'Wide', full: 'Full', show: 'Show', hide: 'Hide',
  left: 'Left', centre: 'Centre', split: 'Half and half', cover: 'Cover', compact: 'Small', portrait: 'Tall', tint: 'Tint', card: 'Card', accent: 'Accent', contrast: 'Opposite', side: 'Beside', above: 'Above', none: 'Hidden',
};
export const say = (name: string) => SAYS[name] ?? name[0].toUpperCase() + name.slice(1);
export { CHOICES, contrast, SECTION, TOP };

/** One choice changed. The first name of a list is what happens by itself, so it is taken out, not written down. */
export function put<K extends 'mode' | 'headings' | 'text' | 'size' | 'corners' | 'space' | 'width' | 'menu'>(design: Design, key: K, value: string): Design {
  const { [key]: _old, ...rest } = design;
  return value === CHOICES[key][0] ? rest : { ...rest, [key]: value };
}
export function putTop(design: Design, key: 'layout' | 'picture', value: string): Design {
  const { [key]: _old, ...top } = design.top ?? {}, { top: _top, ...rest } = design, now = value === TOP[key][0] ? top : { ...top, [key]: value };
  return Object.keys(now).length ? { ...rest, top: now } : rest;
}
export function putColour(design: Design, side: 'colours' | 'dark', key: keyof Colours, value: string): Design {
  const { [key]: _old, ...others } = design[side] ?? {}, { [side]: _side, ...rest } = design, now = value ? { ...others, [key]: value } : others;
  return Object.keys(now).length ? { ...rest, [side]: now } : rest;
}
export function without(design: Design, part: SitePart, key: keyof SectionLook): Design {
  const { [key]: _old, ...now } = design.sections?.[part] ?? {}, { [part]: _part, ...parts } = design.sections ?? {}, { sections: _all, ...rest } = design;
  const sections = Object.keys(now).length ? { ...parts, [part]: now } : parts;
  return Object.keys(sections).length ? { ...rest, sections } : rest;
}
export function putPart<K extends keyof SectionLook>(design: Design, part: SitePart, key: K, value: SectionLook[K] | undefined): Design {
  const bare = without(design, part, key);
  return value === undefined ? bare : { ...bare, sections: { ...bare.sections, [part]: { ...bare.sections?.[part], [key]: value } } };
}
/** Another theme starts as it was drawn. What the person decided about their sections stays. */
export const wear = (design: Design, variation?: string): Design => ({ ...(design.sections ? { sections: design.sections } : {}), ...(variation ? { variation } : {}) });

export const isHex = (v: string) => /^#[0-9a-f]{6}$/i.test(v);
/** How well the text reads on the ground, when the person changed either: null when they did not, or when it reads. */
export function hardToRead(site: Site, side: 'colours' | 'dark'): number | null {
  const own = site.design[side], [ground, ink] = swatch(site.theme, site.design.variation);
  if (!own?.background && !own?.text) return null;
  if (side === 'dark' && !(own.background && own.text)) return null;   // the theme's own dark is not known here
  const n = contrast(own.text ?? ink, own.background ?? ground);
  return own.text && n < 4.5 ? n : null;
}
