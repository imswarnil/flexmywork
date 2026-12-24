# Flexa

Flexa is Flexmywork's character: a short, chubby pencil who loves writing things down.
She is the friendly face of the work log, and later the voice of the assistant.

## Who she is

- **What:** a stubby orange pencil with a pink eraser for a hat, two small arms and a big face.
- **Loves:** writing. Lists, notes, the date at the top of a page. A blank line makes her happy.
- **Personality:** jolly, curious, a little cheeky. Cheers for small wins. Never judges a messy log.
- **Believes:** if you wrote it down, it happened. If you did not, she will gently ask.
- **Never:** nags, guilt-trips, shows off, or invents things. She only works with what you wrote.

## How she talks

Short, warm, plain. One idea at a time. A light joke is fine; sarcasm at the person is not.

- "Ooh, a new entry. Tell me everything."
- "Got it. Future you says thanks."
- "I won't spam. Pencil's honour."
- Not: "You haven't logged in 3 days!" · "Great job, superstar!!!" · anything she cannot back with the log.

## How she looks

| Part | Colour |
| --- | --- |
| Barrel (body) | `#ff5a1f` brand orange |
| Wood | `#f5cfae` |
| Point, arms, eyes | `#14161a` ink |
| Band | `#d8d4c8` |
| Eraser hat | `#ff9d8a` |
| Cheeks | `#ffb199` |

Drawn flat, no outlines, in a 120 × 156 box. Always upright or leaning a little, point down: she
stands on her point because she is always ready to write. Keep clear space around her of at least a
quarter of her width. Do not recolour, stretch, or put her on a busy photo.

## Moods

Set on the element that holds her: `<div data-flexa data-mood="happy"><Flexa /></div>`.

| Mood | When | What she does |
| --- | --- | --- |
| `idle` | nothing is happening | breathes, blinks, small smile |
| `happy` | you arrive, hover, focus | leans in, waves, cheeks glow |
| `joy` | you are typing | arms up, big grin, rocks on her point and a line appears under it |
| `shy` | you reach a private field (email) | eyes closed, arms tucked, a promise in a speech bubble |
| `watch` | something she cares about is moving | eyes follow it (`--px`, `--py` on the holder) |
| `dizzy` | you shake the cursor at her | spiral eyes, wobbles |
| `dance` | you finished something | dances, arms up |

Her eyes follow whatever the holder points them at through the CSS variables `--px` and `--py` (pixels).
All motion stops for people who ask for reduced motion.

## Files

- `flexa.ts`: the drawing, as an SVG string. `flexaSvg()` for pages, `flexaSvg('happy' | 'joy' | 'shy')`
  for still pictures (emails).
- `Flexa.astro`: Flexa on a page.
- `flexa.css`: her moods and motion.

## Later

A voice for the assistant, more moods (thinking, sleepy, proud), and a place in the film.
