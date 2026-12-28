# Applying for a job

You press **Apply** on a job. You pick the resume, see what will go on the form, and the posting opens. With our browser extension the form
is filled in for you. Without it, everything is beside you to copy, and the resume is there as a Word file. You read the form, change what
you like, and press its button yourself. Then the app asks if you sent it, marks the job as applied, and offers your next saved job.

## Why we do not send it for you

We looked at sending applications on their own. It can not be done honestly today:

- The hiring systems take applications from the employer's own page, or through an interface that needs **the employer's** key. We have none, and neither do you.
- Many forms have a captcha. It is there to stop exactly this, and we do not go around it.
- Their terms often forbid automatic applications, and it would be your name that is turned away.
- Forms ask things only you can answer. A wrong answer sent in your name is worse than an empty one.

So the typing is ours and the sending is yours. Going through saved jobs one after another is the fast way: press "Apply to your saved jobs".

## What is kept

Your application details are one private row of your account (`APPLY`, see `services/app/API.md`). They are in your export and are removed with your account.
No public page, resume or connected tool can read them. Questions about gender, race, religion, health, age, a criminal record, or id and bank
numbers are never kept and never filled in: the server refuses them, and the extension has the same rule.

## The extension (`apps/extension/`)

Plain files, no build step, no code from anywhere else. What each does:

| File | What it does |
| --- | --- |
| `bridge.js` | Runs on the app's address only. Passes one application from the app to the extension. |
| `background.js` | Holds it in memory (`chrome.storage.session`) until the form is filled, the tab is closed, or 30 minutes are over. Opens the job's page. |
| `packet.js` | Checks every part of what the app hands over, and that a page is the job's own. |
| `match.js` | Decides by fixed rules which detail a field asks for. When it is not sure, the field stays empty. |
| `page.js`, `fill.js` | Fill the fields you can see, mark them, and list the ones left for you. |

- **Save this job**: on any page, its small window offers to save the job. The app opens with the page's address filled in, and the person presses there to have it read. The address goes behind the `#`, which is not sent to a server.
- Where you work now (company and title) comes from Companies: the one with a start and no end. Never from a confidential one.
- It works by itself on Greenhouse, Lever, Ashby, SmartRecruiters, Workable and Recruitee. On a company's own careers page, press its button in the toolbar, then **Fill in this page**.
- Many companies have Greenhouse send a posting on to their own site. We open the form alone, which stays on Greenhouse (`formOf` in `packet.js`).
- It fills in only on the exact address of the job's posting, and on a shared address only for the same company. A page can read whatever is typed into it, so this matters.
- If a company's page moves you to another site for the form, it does not follow by itself. Press its button there: it names the site and fills in only after your yes.
- When it finds no form it says so on the page. For a field it could not fill, it shows what you saved with a button to copy it.
- The app is told how many fields were filled and how many are left. Numbers only, and only to your own open tab.
- It leaves alone: passwords, captchas, tick boxes for consent, private questions, and anything that already has something in it.
- It never presses a button of the page. A test fails if code that could is added.
- Once the form is filled the details are gone from it. A form that loads a new page for each step gets only its first page filled in.
- Lists a page draws itself, with no real list behind them, are left to you.

### Getting it

People get it from `flexmywork.com/extension`: the steps, and a zip that `scripts/deploy-app.sh` makes from this folder and puts at `app.flexmywork.com/flexmywork-apply.zip`.
Once it is in the Chrome Web Store, set `EXPO_PUBLIC_EXTENSION_URL` and change that page.

### Trying it

```sh
scripts/pack-extension.sh                        # for app.flexmywork.com
scripts/pack-extension.sh http://localhost:8081  # for the app on your computer
```

Then in Chrome: `chrome://extensions`, switch on **Developer mode**, **Load unpacked**, and pick `apps/extension/dist/flexmywork-apply`. Reload the app. After packing a new version, press the round arrow on its card there.

If you run your own copy (`docs/self-hosting.md`), give the script your own address: `scripts/pack-extension.sh https://work.example.com`. That one listens to your copy only.

### Tests

`pnpm --filter @flexmywork/app test` checks the rules. This runs the real extension in Chrome against made-up forms, and no company's page is opened:

```sh
export OUT="$(mktemp -d)"   # so that the copy you loaded in Chrome stays as it is
scripts/pack-extension.sh https://localhost:8443 && node apps/extension/fixtures/run.mjs
```

### Putting it in the Chrome Web Store

Only the owner can do this:

1. Open a developer account at the Chrome Web Store. Google asks a one-time fee.
2. Run `scripts/pack-extension.sh` with no address and upload `apps/extension/dist/flexmywork-apply.zip`.
3. Say what it is for: "Fills in a job application with the person's own details when they ask for it." The reasons for what it asks:
   `storage` holds one application in memory; `scripting` and the listed sites are for filling in the form; `activeTab` is for a careers page the person presses the button on; `alarms` drops the details after 30 minutes.
4. Under data use, say that it handles personal details to fill in the form and passes them to nobody else. Link `https://flexmywork.com/privacy`.
5. When it is approved, build the app with `EXPO_PUBLIC_EXTENSION_URL` set to its store page, so "Have forms filled in for you" leads there.

For a new version, raise `version` in `manifest.json` first.
