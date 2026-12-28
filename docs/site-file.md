# The site file

How a person's public page looks, as one small text. Settings on the Website page of the app shows it, takes changes with the
page beside it, says what is wrong and on which line, and opens, downloads and copies it. The same choices are made by hand in
the designer (`/website?design=1`), on the page itself.

**It is the look and nothing else.** No name, text, link, picture or address is in it, so it can be given to anyone.
It holds only what is listed here. There is no HTML, CSS, script, web address or expression in it, and there will not be.

```yaml
flexmywork: 1          # the version of this file
theme: brutal
variation: mint
mode: auto
colours:
  accent: "#0a7d55"
top:
  layout: split
sections:              # the order here is the order on the page
  projects:
    columns: 2
    width: wide
  about:
  skills:
    columns: 3
  education:
    beside: yes
  log:
    show: no
```

Only `theme` is needed. What is left out is as the theme does it. Sections that are not named come after the ones that are.

## Settings
| Name | What it may be |
|---|---|
| `theme` | see below |
| `variation` | one of the theme's three |
| `mode` | `auto` (as the reader's screen), `light`, `dark` |
| `headings`, `text` | `theme`, `grotesk`, `sans`, `space`, `serif`, `book`, `mono`, `plex`, `source`, `lora` |
| `size` | `normal`, `small`, `large` |
| `corners` | `theme`, `square`, `soft`, `round` |
| `space` | `normal`, `tight`, `roomy` |
| `width` | `theme`, `narrow`, `normal`, `wide`, `full` |
| `menu` | `show`, `hide` |
| `colours` | `accent`, `background`, `text`: `theme`, or `"#1a2b3c"`. `accent` may also be `orange`, `teal`, `blue`, `violet`, `rose`, `green`, `gold` |
| `dark` | the same three, for a reader whose screen is dark |
| `top` | `layout`: `theme`, `left`, `centre`, `split`, `cover`, `compact`. `picture`: `theme`, `portrait`, `square`, `round`, `wide` |
| `sections` | `about`, `experience`, `projects`, `log`, `skills`, `education`, `contact` |

In a section:

| Name | What it may be |
|---|---|
| `show` | `yes`, `no`. `no` leaves it out of the public page. `yes` does not show what is switched off in Content |
| `width` | `normal`, `wide`, `full` |
| `background` | `theme`, `tint`, `card`, `accent`, `contrast` |
| `title` | `theme`, `side`, `above`, `centre`, `none` |
| `columns` | 1 to 3, for `experience` and `education` 1 to 2. `contact` has none |
| `beside` | `yes` puts it next to the section before it. Two at most stand side by side, and on a phone they stand under each other |

## Themes
| Theme | Variations |
|---|---|
| `paper` | `warm`, `sage`, `sky` |
| `ink` | `ember`, `violet`, `forest` |
| `mono` | `teal`, `blue`, `plum` |
| `serif` | `claret`, `navy`, `moss` |
| `bold` | `blue`, `tomato`, `pine` |
| `grid` | `teal`, `peach`, `night` |
| `side` | `violet`, `sand`, `navy` |
| `poster` | `yellow`, `coral`, `mint` |
| `brutal` | `sun`, `bubblegum`, `mint` |
| `magazine` | `classic`, `sand`, `noir` |
| `swiss` | `red`, `blue`, `black` |
| `bento` | `candy`, `slate`, `clay` |
| `terminal` | `green`, `amber`, `printout` |
| `glass` | `dawn`, `mint`, `dusk` |
| `studio` | `lime`, `copper`, `ice` |
| `retro` | `desktop`, `plum`, `homepage` |
| `newspaper` | `daily`, `salmon`, `evening` |
| `play` | `crayon`, `sorbet`, `jungle` |
| `atelier` | `ivory`, `olive`, `midnight` |
| `gradient` | `sunset`, `ocean`, `grape` |
| `blueprint` | `blue`, `white`, `carbon` |
| `card` | `plain`, `blush`, `night` |

## How it is written
A strict part of YAML: a name, a colon and a value, two spaces further in for what belongs inside, `#` for a comment. Lists, `{ }`, anchors
(`&`, `*`), tags (`!`) and blocks of text (`|`, `>`) are refused. The same as JSON works too. A file is up to 8 KB and 300 lines, three levels deep.

A word we do not know is a mistake, not skipped, and the whole file waits until it is put right. A text colour that is hard to read on its
background is allowed, said, and moved on the page until it reads (4.5 to 1).

## For whoever changes it
- The list of what may be chosen, the two readers and the check: `services/app/src/sitefile.mjs`. The app runs the same file; the API checks what it is sent with it.
- How it is drawn: `apps/app/public/p/design.js` (rows, colours, classes), `layout.css`, and `themes/<theme>.css`, loaded only by a page that wears it.
  A page with no design loads none of it and looks as it always did.
- The designer: `apps/app/src/components/website/designer/`. It reaches into `preview.html` from outside, and its one style sheet for the page is
  `apps/app/public/designer/canvas.css`; nothing of it is in `public/p/`, so a published page never has it. A new choice needs a drawing in `glyph.tsx`.
- Names and small colours in the gallery: `apps/app/src/components/website/themes.ts`.
- A new theme goes in all of these, and in the list above. `apps/app/test/design.test.mjs` fails when they disagree or a colour does not read;
  `services/app/test/sitefile.test.mjs` holds the hostile files. Change the `?v=` in `index.html` and `preview.html`, and `VERSION` in `model.js`.
