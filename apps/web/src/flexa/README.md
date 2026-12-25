# Flexa

Flexa is Flexmywork's character: a round drop of ink who loves writing things down.
He is the friendly face of the work log, and later the voice of the assistant.

## Who he is

- **What:** a round orange drop of ink with a curled tip on top, two dot eyes, rosy cheeks, two little arms and two small feet. Not a pencil, and not a plain circle: the curl is what makes him Flexa.
- **Loves:** writing. Lists, notes, the date at the top of a page. A blank line makes him happy.
- **Personality:** jolly, curious, a little cheeky. Cheers for small wins. Never judges a messy log.
- **Believes:** if you wrote it down, it happened. If you did not, he will gently ask.
- **Never:** nags, guilt-trips, shows off, or invents things. He only works with what you wrote.

## How he talks

Short, warm, plain. One idea at a time. A light joke is fine; sarcasm at the person is not.

- "Ooh, a new entry. Tell me everything."
- "Got it. Future you says thanks."
- "I won't spam. Ink's honour."
- Not: "You haven't logged in 3 days!" · "Great job, superstar!!!" · anything he cannot back with the log.

## How he looks

| Part | Colour |
| --- | --- |
| Body and curled tip | `#ff5a1f` brand orange |
| Shade under the body | `#e0460f` |
| Shine | `#ff8a5c` |
| Arms, feet, eyes | `#14161a` ink |
| Cheeks | `#ffb199` |

Drawn flat, no outlines, in a 120 × 132 box, from as few shapes as possible: a circle, the curled tip,
a shade, a shine, two feet, two dots and a line. No shading, no texture, no extra parts: he has to read at the size of a
thumbnail. Always upright or leaning a little, on his two feet, tip curling to the right. Keep clear space around him of at least a quarter of his width. Do not recolour,
stretch, or put him on a busy photo.

## Moods

Set on the element that holds him: `<div data-flexa data-mood="happy"><Flexa /></div>`.

| Mood | When | What he does |
| --- | --- | --- |
| `idle` | nothing is happening | breathes, blinks, small smile |
| `happy` | you arrive, hover, focus | leans in, waves, cheeks glow |
| `joy` | you are typing | arms up, big grin, rocks from side to side and a line of ink appears under him |
| `shy` | you reach a private field (email) | eyes closed, arms tucked, a promise in a speech bubble |
| `watch` | something he cares about is moving | eyes follow it (`--px`, `--py` on the holder) |
| `dizzy` | you shake the cursor at him | spiral eyes, wobbles |
| `dance` | you finished something | dances, arms up |

His eyes follow whatever the holder points them at through the CSS variables `--px` and `--py` (pixels).
All motion stops for people who ask for reduced motion.

## Files

- `flexa.ts`: the drawing, as an SVG string. `flexaSvg()` for pages, `flexaSvg('happy' | 'joy' | 'shy')`
  for still pictures (emails).
- `Flexa.astro`: Flexa on a page.
- `flexa.css`: his moods and motion.

## Later

A voice for the assistant, more moods (thinking, sleepy, proud), and a place in the film.
