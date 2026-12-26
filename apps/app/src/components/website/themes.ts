// The themes of a public page as the Website tab names them: what each is called, one line about it, and for each
// variation its ground, ink and accent, for the small dots. Which themes and variations there are is decided in one
// place, services/app/src/sitefile.mjs; how they look is in public/p/ (themes.css and themes/).
export type Swatch = [ground: string, ink: string, accent: string];
export type ThemeInfo = { name: string; says: string; colors: Record<string, Swatch> };
/** In the order of the gallery. */
export const THEME_INFO = {
  paper: { name: 'Paper', says: 'Warm and wide, with your name large. Our own look.', colors: { warm: ['#f6f4ee', '#14161a', '#ff5a1f'], sage: ['#eef1e8', '#1c2a20', '#2f6f3a'], sky: ['#eef3f9', '#0f1c2e', '#1f56c4'] } },
  magazine: { name: 'Magazine', says: 'A cover story: huge type, big pictures, a raised first letter.', colors: { classic: ['#ffffff', '#121212', '#b8201c'], sand: ['#f1e8d9', '#23301f', '#23442c'], noir: ['#0d0d0e', '#f6f3ee', '#e9c46a'] } },
  brutal: { name: 'Brutal', says: 'Thick lines, hard shadows and loud colour.', colors: { sun: ['#fdf6e0', '#111111', '#ffd400'], bubblegum: ['#ffd9ec', '#111111', '#ff7dbd'], mint: ['#d3f7e3', '#111111', '#35e0a1'] } },
  swiss: { name: 'Swiss', says: 'A strict grid, one strong colour, numbered work.', colors: { red: ['#ffffff', '#111111', '#d4122f'], blue: ['#f2f3f0', '#111111', '#0a43c4'], black: ['#f7f4ee', '#111111', '#111111'] } },
  bento: { name: 'Bento', says: 'Rounded tiles of many sizes, fitted together.', colors: { candy: ['#f4f1ff', '#1b1730', '#5b34c4'], slate: ['#0a0b0f', '#f2f4f8', '#b8f34a'], clay: ['#efe6dc', '#2c1f16', '#9a3b16'] } },
  studio: { name: 'Studio', says: 'Dark and quiet, with your name across the whole page.', colors: { lime: ['#0b0b0c', '#f3f2ee', '#d6ff3f'], copper: ['#14100d', '#f7ece2', '#ff9a5c'], ice: ['#0a1018', '#eaf4ff', '#8fe3ff'] } },
  atelier: { name: 'Atelier', says: 'Fine lines, a slim old serif and a lot of room.', colors: { ivory: ['#faf8f3', '#2b2822', '#7c5a2b'], olive: ['#eff0e6', '#2a2f1d', '#525c26'], midnight: ['#0e1424', '#ece7da', '#e2c58f'] } },
  glass: { name: 'Glass', says: 'Soft light behind clear panels.', colors: { dawn: ['#fbeef0', '#231b2e', '#a02c62'], mint: ['#eaf8f3', '#10302a', '#0c6b56'], dusk: ['#11122b', '#f3f3ff', '#a9c4ff'] } },
  gradient: { name: 'Gradient', says: 'A wash of colour behind clean type.', colors: { sunset: ['#ffffff', '#17131c', '#a8261f'], ocean: ['#ffffff', '#17131c', '#0b5a8f'], grape: ['#ffffff', '#17131c', '#6a24c4'] } },
  newspaper: { name: 'Newspaper', says: 'Columns, rules and a name plate.', colors: { daily: ['#f7f4ea', '#1b1a16', '#1b1a16'], salmon: ['#fff0e3', '#1b1a16', '#8a1f45'], evening: ['#14161b', '#eceae4', '#ffc46b'] } },
  play: { name: 'Play', says: 'Bright shapes and cards, a little out of line.', colors: { crayon: ['#fff7ea', '#2a1f3d', '#c02a5b'], sorbet: ['#fdeef6', '#40163a', '#8a2c9e'], jungle: ['#eef7e6', '#12331f', '#17693c'] } },
  terminal: { name: 'Terminal', says: 'A dark screen, one typeface, a blinking cursor.', colors: { green: ['#050a06', '#b9f5c4', '#4dff7c'], amber: ['#0d0700', '#ffd59a', '#ffb000'], printout: ['#fbfbf6', '#1f2a22', '#14613a'] } },
  retro: { name: 'Retro', says: 'Windows and buttons from an old desktop, or an early home page.', colors: { desktop: ['#0b7a7a', '#101010', '#12239e'], plum: ['#5e3a6e', '#101010', '#6a1b7d'], homepage: ['#f3ecd2', '#1c1a14', '#0000c4'] } },
  blueprint: { name: 'Blueprint', says: 'Drawn on squared paper, with every part numbered.', colors: { blue: ['#123a86', '#f1f6ff', '#ffffff'], white: ['#fbfcfe', '#14264a', '#1a4fb8'], carbon: ['#121315', '#eceef0', '#ff9d3c'] } },
  card: { name: 'Card', says: 'One narrow column, like a card with your links on it.', colors: { plain: ['#eceae5', '#1c1c1b', '#1c1c1b'], blush: ['#f8dfe2', '#3c161f', '#9c2347'], night: ['#05060a', '#eef0f7', '#a8b8ff'] } },
  ink: { name: 'Ink', says: 'Always dark. Each project is a wide picture.', colors: { ember: ['#0f1114', '#f1efe8', '#ff6a33'], violet: ['#110e1a', '#f0ecfa', '#a583ff'], forest: ['#0c1411', '#eaf3ed', '#62c98d'] } },
  mono: { name: 'Mono', says: 'A readme. Words only, and pictures when a project is opened.', colors: { teal: ['#fdfdfc', '#1b1d22', '#0f766e'], blue: ['#f7f9fc', '#17202c', '#1d5fc2'], plum: ['#fdf8fb', '#2a1826', '#9a2a72'] } },
  serif: { name: 'Serif', says: 'Set like a book, down the middle.', colors: { claret: ['#fbf8f1', '#221c18', '#8a1c3c'], navy: ['#f6f8fb', '#16203a', '#1f3f8f'], moss: ['#f4f4ea', '#262a18', '#56621c'] } },
  bold: { name: 'Bold', says: 'A big band of colour on top.', colors: { blue: ['#ffffff', '#111318', '#2456c9'], tomato: ['#ffffff', '#111318', '#bf2f12'], pine: ['#fbfaf4', '#111318', '#17573f'] } },
  grid: { name: 'Grid', says: 'Everything in tidy tiles.', colors: { teal: ['#eceff3', '#14161a', '#0f766e'], peach: ['#fbe9df', '#2b1a13', '#ad3d10'], night: ['#0b0d14', '#eef1fa', '#9db8ff'] } },
  side: { name: 'Side', says: 'You on the left, your work beside it.', colors: { violet: ['#ffffff', '#1a1c20', '#6d3fc0'], sand: ['#fffdf9', '#2a241b', '#8a4b12'], navy: ['#ffffff', '#1a1c20', '#1d4fa8'] } },
  poster: { name: 'Poster', says: 'Your name as large as it goes.', colors: { yellow: ['#ffd84d', '#111111', '#111111'], coral: ['#ff7f6b', '#111111', '#111111'], mint: ['#7fe3bd', '#111111', '#111111'] } },
} satisfies Record<string, ThemeInfo>;
export type SiteTheme = keyof typeof THEME_INFO;
export const SITE_THEMES = Object.keys(THEME_INFO) as SiteTheme[];
export const swatch = (theme: SiteTheme, variation?: string): Swatch => { const { colors } = THEME_INFO[theme] as ThemeInfo; return colors[variation ?? ''] ?? Object.values(colors)[0]; };
