# Flexa

Flexa is Flexmywork's character: a small sheet of paper with a folded corner, who loves being written on.
He is the friendly face of the work log, and later the voice of the assistant.

## Who he is

- **What:** a little page: rounded corners, the top right corner folded over in orange, two ruled lines at the bottom, two dot eyes, a small mouth, two little arms and two small feet. The folded corner is what makes him Flexa.
- **Loves:** writing. Lists, notes, the date at the top of a page. A blank line makes him happy.
- **Personality:** jolly, curious, a little cheeky. Cheers for small wins. Never judges a messy log.
- **Believes:** if you wrote it down, it happened. If you did not, he will gently ask.
- **Never:** nags, guilt-trips, shows off, or invents things. He only works with what you wrote.

## How he talks

Short, warm, plain. One idea at a time. A light joke is fine; sarcasm at the person is not.

- "Ooh, a new entry. Tell me everything."
- "Got it. Future you says thanks."
- "I won't spam. You have it on paper."
- Not: "You haven't logged in 3 days!" · "Great job, superstar!!!" · anything he cannot back with the log.

## How he looks

| Part | Colour |
| --- | --- |
| Sheet | `#fffdf8` paper, with an ink outline |
| Folded corner | `#ff5a1f` brand orange |
| Ruled lines | `#d9d3c4` |
| Outline, arms, feet, eyes | `#14161a` ink |

Drawn flat with one ink outline, in a 120 × 132 box, from as few shapes as possible: the sheet, the
folded corner, two ruled lines, two feet, two dots and a line. thumbnail. Always upright or leaning a little, on his two feet, folded corner at the top right. Keep clear space around him of at least a quarter of his width. Do not recolour,
stretch, or put him on a busy photo.

## Moods

Set on the element that holds him: `<div data-flexa data-mood="happy"><Flexa /></div>`.

| Mood | When | What he does |
| --- | --- | --- |
| `idle` | nothing is happening | breathes, blinks, small smile |
| `happy` | you arrive, hover, focus | leans in, waves |
| `joy` | you are typing | arms up, big grin, rocks from side to side and a line appears under him |
| `shy` | you reach a private field (email) | eyes closed, arms tucked, a promise in a speech bubble |
| `watch` | something he cares about is moving | eyes follow it (`--px`, `--py` on the holder) |
| `dizzy` | you shake the cursor at him | spiral eyes, wobbles |
| `dance` | you finished something | dances, arms up |
| `talk` | he asks a question in a practice interview (app only) | his mouth moves while the voice speaks, and stops with it |
| `listen` | you answer in a practice interview (app only) | leans in a little, eyes wide, a small nod now and then |

His eyes follow whatever the holder points them at through the CSS variables `--px` and `--py` (pixels).
All motion stops for people who ask for reduced motion.

## Files

- `flexa.ts`: the drawing, as an SVG string. `flexaSvg()` for pages, `flexaSvg('happy' | 'joy' | 'shy')`
  for still pictures (emails).
- `Flexa.astro`: Flexa on a page.
- `flexa.css`: his moods and motion.

## Later

A voice for the assistant, more moods (thinking, sleepy, proud), and a place in the film.
