# What is released, and in which order

The code of every part stays in the repository. What people see is one word for each page, `state` in `apps/app/src/constants/tabs.ts`:
nothing (open) or `off` (not shown anywhere). We do not show what is still coming, in the app or on the site: everything a person sees works. Words on the site:
`apps/web/src/data/launch.ts`. Is the app open to everybody: `packages/shared/launch.json`.

## Phase 1: log your work, use it for the next job
| Part | What is in it |
| --- | --- |
| Sign in | Email, password and a code that can be sent again; Continue with Google; stay signed in |
| Work log | Worked, Learned, Challenge; the company you work at is filled in; skills are noticed and confirmed; words that go on with what you write; Personal |
| Your work | Companies as a timeline, projects with an overview and suggestions, skills |
| Bring a resume | Read by rules, then more closely by a model; checked step by step; can be undone |
| Prepare | Discover (search, job alerts) and Dream companies (their openings, a plan to get there) |
| Next job | Overview, Applications, Resumes, Tailor |
| Your AI | Claude, ChatGPT, Codex, Gemini CLI, Cursor, VS Code and others (`packages/shared/agents.json`), for all the thinking the app does not do itself |
| Around it | Tour, guest mode, search, export, delete, leaderboard |
| The team | Insights, Planning, and the rest of the console |

## Phase 2: yours to show and keep
Website of your own with its chat, Documents. Both are built and not shown. Before they open: a look at each on a phone, and the
limits of the plans switched on (`PLAN_LIMITS`), because both use space.

## Phase 3: get ready
Ask your log (the chat window is kept as it is), Prepare and Practice interview. Before: answers checked against real logs of a few people who agreed to it.

## Phase 4: grow
Upskill, Plan, Goals and Pay. They overlap today: first decide which questions each answers, then merge what says the same.

## Later
Plus and Pro on sale and paid boosts (a lawyer reads the terms first), GitHub as a source of entries, the phone apps in the stores.

## How a part moves on
1. Its card in the console's Planning is done, with what was not good enough written on it.
2. `state` is taken off, the site's `FIRST` and `OPENED` say it (a test keeps them in step with the app), the changelog gets its entry.
3. Staging first, looked at wide and on a phone, then live.
