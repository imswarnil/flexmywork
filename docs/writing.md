# Help with writing

A person presses a button and gets a suggestion: a clearer log entry, a better resume line, a resume fitted to one job, a plan
that knows their work. They take it or leave it. A language model writes it, on Amazon Bedrock.

Two jobs may start without a press, and only for somebody who read where their text goes and said yes on this device (`asIWrite` in `data/writer.ts`):
`finish`, when somebody pauses while they write an entry, and `resume`, when a resume is brought in. That is on by itself only where the plan has room
(200 credits a month or more). On Free a press on "Suggest as I write" beside the box switches `finish` on; a resume always waits for a press there.
By itself `finish` is asked once for an entry on Free and up to three times on a larger plan, each time after five more words, and never for more than half
of a month's credits (`roomAlone`). Everything else waits for a press.

## Words that go on with what you write
Most of it needs no model and costs nothing (`apps/app/src/data/finish.ts`, tested in `test/finish.test.mjs`). Grey words stand behind the last letter; Tab or the
right arrow takes them, Escape leaves them, and the first blank is marked so that the next key writes over it. In this order:
1. how the person begins or goes on themselves, from their own entries, never with a figure of another day;
2. a name they use, in its own spelling;
3. how an entry often begins (`data/phrases.ts`), with a blank for every fact;
4. an ending for what the entry does not say yet: written by `finish` when that is on, from fixed rules when not.

The empty box offers four ways to begin. An entry that is being changed gets the same words once something was typed. The pieces: `components/log/ghost.tsx` (the
keys and the grey words), `smart-box.tsx` (the box), `endings.tsx` (the endings). Nothing here may ever say what happened: that is always a blank.

It is **off** until the function's setting `WRITER` is `on` (last section). While it is off no button shows.

## Where things are
| What | Where |
| --- | --- |
| The two models, their prices, the one call that asks them, what happens when one is away | `services/app/src/model.mjs` |
| The jobs: what each sends, how it is asked, what may come back | `services/app/src/writer-tasks.mjs` |
| Who may ask, credits, limits, what may leave | `services/app/src/writer.mjs` |
| Plain words, made-up facts, how a person writes. No model | `services/app/src/writer-words.mjs` |
| The app: one hook, one panel | `apps/app/src/data/writer.ts`, `apps/app/src/components/writer/` |

## Which model does what
| Job | Button | Model | Credits, at the most |
| --- | --- | --- | --- |
| `entry` | Improve: clearer, shorter, or spelling only | light | 8, mostly 1 to 3 |
| `finish` | Endings for an entry that is being written, with blanks to fill in | light | 2, mostly 1 |
| `resume` | Read it closely, when a resume is brought in | heavy | 17, mostly 8 |
| `line`, `project` | the same, for a resume line and a project | light | 4 and 5 |
| `steps` | Suggest steps, on a goal | light | 5 |
| `answer` | Answers in words, in Ask | light | 6 |
| `summary` | Write it from my resume | heavy | 8 |
| `cards` | Suggest cards, on the plan of a project | heavy | 10 |
| `goal` | Make it a plan, under an answer of Ask | light | 6 |
| `questions` | Write them, on Prepare: questions for one job | heavy | 16 |
| `ideas` | Suggest projects, on Projects | heavy | 14 |
| `group` | Put entries into projects, on Projects and a company | heavy | 13 |
| `letter` | Write a letter, on a saved job | heavy | 13 |
| `review` | Sum up my work, on the Work log | heavy | 15 |
| `story` | Write it from my log, on a project | heavy | 15 |
| `roadmap` | Fit it to me, on a new career plan | heavy | 17 |
| `tailor` | Suggest changes, for one job | heavy | 17 |

"Improve these lines" on a resume is the `line` job once for each line of one job, at most eight, one after the other (`components/writer/improve-lines.tsx`).
Each answer is checked against its own line only, and the person ticks what to take. What stands under a confidential company is never sent.

One text goes to the light model. What has to weigh many things against each other goes to the heavy one. **Both are Claude Haiku 4.5 for now**:
AWS does not offer this account the newer models and answers "not available for this account" (seen on 28 December 2026 for Haiku 5.5, Sonnet 5 and
Sonnet 5.6; asking for them goes through AWS). The rows for Haiku 5.5, about a tenth of the price, and Sonnet 5.6 wait in the note at the
top of `model.mjs`. `scripts/deploy-app-api.sh` says so when the code asks for a model the function's role may not use. When the heavy model is another one and is away, the light one answers in its place, never the other way round.
Both are asked through Bedrock's India addresses, so a request is answered in Mumbai or Hyderabad.

## What may leave
Only what the job needs, and only after a press or for the two jobs named at the top. Entries marked Personal (`private` in the data), and everything of a confidential company, are never read for it.
Names on the person's hide list and names of confidential companies become stand-ins and are turned back in the answer. A text
that holds a key, an email address or a long number is refused. Pay, strengths, upskilling, what was said in a practice interview and application
details have no way in: do not add one.

For `resume` only numbered lines go, without the name, the contact details, the links and anything of a confidential company. The model answers with line
numbers and kinds, never with words, so what is saved is always the resume's own text; when its reading is worse than the rules', theirs stays (`resume-closer.mjs`).

A visitor's question on a public page is the one thing sent without the owner's press (`sitewords.mjs`): the question and the quotes the page already
shows, nothing from the log. The owner can switch it off (`chat.words`) and the plan caps it each month.

## What may come back
Rules check every suggestion, whatever the model says:
- a figure or a name that is not in the source: thrown away
- for a job application: a word of the job that the person's own line does not show: thrown away
- a line or a sentence that names no entry or line we sent: thrown away
- "by doing this", when the source does not say that is how it was done: cut out
- dashes used as commas and the words machines like: replaced with plain ones, unless the person writes that way too

The rules catch figures and names. They cannot catch every untrue sentence, so a suggestion is always shown beside the original and
is never saved by itself.

For a project the aim is a story somebody else understands in a minute: what was wrong, what this person did, what is better now. `story` leaves a
part empty when the log does not show it and asks the person a question instead, and figures under Results are never filled in. `cards` works
backwards from the goal: something to show early, one card for showing it to people who have the problem, one for finding out whether it worked.

It should sound like the person: three short entries of theirs and a few counted facts (length of a sentence, "I" or not) go along.

## What it costs, and who pays
One credit is US$0.001 of what the model costs us (`CREDIT_USD`). Free has 20 a month, Plus 330, Pro 800 (`plan-limits.mjs`). The most a job can cost is
taken first, in one step, and what it did not use is given back. An answer we could not use is free for the person, three times a month.

These hold even while the limits of the plans are off:
- 60 jobs a person a day, 10 of them heavy
- 3,000 credits a day for everybody together, which is US$3 (`WRITER_DAY` sets another number)

`cd services/app && SHOW=1 node --test test/cost.test.mjs` prints what is left of each price when a person uses everything, and fails
under 60%. After changing a model, its price, `sent`, `most` or the credits of a plan, run it.

## Changing a prompt
The rules for all jobs are `RULES`; each job has its own words beside it. Change one thing, then try it on a few of your own entries on
staging and read the answers next to the originals. The tests use a made-up model: they show that the rules hold, not that the words are good.

## Switching it on
1. An administrator writes the role again, which allows the model and no other: `infra/create-app-api.sh`.
2. The first use of a Claude model signs the account up through AWS Marketplace. An administrator does it once, by asking each model
   something in the Bedrock console, and filling in Anthropic's form if it asks. Until then AWS answers `AccessDeniedException`, and the function's
   log says why in one word (`whyNot` in `model.mjs`). The function's own role may not sign up for anything, on purpose.
3. `scripts/deploy-app-api.sh`, then `scripts/set-app-key.sh WRITER` and type `on`. This also gives the function 29 seconds, which the heavy jobs need.
4. Try each button on your own account. Then set `creditsOpen` to `true` in `packages/shared/pricing.json` and publish the site and the app.

To stop it at once: `scripts/set-app-key.sh WRITER` with an empty value.

A heavy job holds one of the function's places for up to 23 seconds. With the ten places a new AWS account has, a few at once slow
everybody down: ask AWS for more before opening the doors wide.
