# Brand

## The logo

One logo: three log entries stacked, a long bar, a shorter bar and an orange dot for the newest one.
Together they read as the letter F. Everything is made from the one drawing in
`apps/web/scripts/make-logo-assets.py`; on the site itself it is drawn by `src/components/Logo.astro`.

Files, all in `apps/web/public/logo/`:

| File | Use |
| --- | --- |
| `mark.svg` | the mark, dark, for light backgrounds. Use this first. |
| `mark-on-dark.svg` | the mark, cream, for dark backgrounds |
| `mark-512.png`, `mark-128.png` | the mark where SVG does not work (emails, link previews) |
| `lockup.png` | the mark with the name, for light backgrounds |
| `lockup-on-dark.png` | the mark with the name, for dark backgrounds |

Browser and phone icons live in `apps/web/public/` because browsers look for them there:
`favicon.ico`, `favicon.svg`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`,
`icon-maskable-512.png`. They are the same mark on a dark square. `og.png` is the link preview.

To rebuild everything: `python3 scripts/make-logo-assets.py` from `apps/web`, then
`node scripts/og-image.mjs <fonts folder>` for `og.png` and the two lockups.

Rules: do not recolour, stretch, outline or rotate it. Keep clear space around it of at least half its
width. The dot is always orange.

## Colours

| Name | Hex |
| --- | --- |
| Paper (background) | `#f6f4ee` |
| Ink | `#14161a` |
| Orange (accent) | `#ff5a1f` |
| Teal | `#1fa59c` |
| Sun | `#f2b705` |

## Type

Bricolage Grotesque for headings, Hanken Grotesk for text, a monospace for small labels.

## Flexa

The character. See `apps/web/src/flexa/README.md`.
