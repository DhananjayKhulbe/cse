# Stack

A personal learning platform for computer systems, data structures and algorithms, and modern C++. It combines three interactive textbooks, a question bank, spaced repetition and analytics in one installable web app.

It runs entirely in the browser. There is no account, no server, no tracking and no paid service, and after the first visit it works without a connection.

All 243 sections of the three books are written: 257 lessons and 2,537 questions, plus 34 generators that produce endless variations. The counts per section are in [CONTENT_COVERAGE.md](CONTENT_COVERAGE.md). What has been tested, what has not, and how to continue is in [PROGRESS.md](PROGRESS.md).

## Run it on your computer

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
npm install
npm run dev        # development server with live reload
```

Service workers are disabled in development. To try offline mode, use the production build:

```bash
npm run build
npm run preview    # http://localhost:4173
```

| Command | What it does |
|---|---|
| `npm run build` | Compiles the content, type-checks and builds `dist/` |
| `npm run validate` | Checks all content without building |
| `npm run verify:snippets` | Compiles and runs C, C++ and assembly from questions and compares the results with the marked answers (needs gcc and g++) |
| `npm test` | Unit tests: engine, backups, migration, generators, content |
| `npm run e2e` | Browser tests against `dist/`, including offline, backup and update (needs [Playwright](https://playwright.dev): `npm i --no-save playwright && npx playwright install chromium`) |
| `node tests/e2e/lessons.mjs 390` | Opens every page at this width and reports errors and overflow (same requirements) |
| `npm run coverage` | Rewrites `CONTENT_COVERAGE.md` |
| `npm run icons` | Regenerates the app icons |

## Put it online for free

The app is a folder of static files with relative paths, so any static host works, at a domain root or in a subfolder. HTTPS is required for offline use; both hosts below provide it.

**GitHub Pages.** The workflow in `.github/workflows/deploy.yml` builds, tests and publishes every push to `main`.

1. In the repository, open Settings, then Pages. Under *Build and deployment*, set *Source* to **GitHub Actions**.
2. Push to `main`, or start the workflow by hand from the Actions tab.
3. The address is `https://<user>.github.io/<repository>/`.

On a free GitHub account, Pages needs a public repository. The published site is public in any case, but it contains only the lessons, never your progress.

**Cloudflare Pages.** Connect the repository, set the build command to `npm run build` and the output directory to `dist`, and add the environment variable `NODE_VERSION` = `22`. This also works with a private repository.

## Install on iPhone

1. Open the address in **Safari**.
2. Tap Share, then **Add to Home Screen**.
3. Open Stack **from the new icon** once while online. Go to Settings, Offline, and wait for "Everything is on this device".
4. Turn on airplane mode and open it again to be sure.

Start studying in the installed app, not in the Safari tab. iOS keeps separate storage for the two, so answers given in the tab do not appear in the app. If that has already happened, export a backup in Safari and import it in the app.

On a computer, use the install icon in the address bar of Chrome or Edge, or File, Add to Dock in Safari.

## Your data

Everything you do is saved at once in IndexedDB, a database inside the browser. It survives reloads, closing the app, restarts, being offline and updates of the app or its content.

It does **not** survive everything. It is lost if you delete the app or clear website data, use a private window, or lose the device, and a browser may evict storage when the disk is nearly full. The app asks the browser for persistent storage, which reduces the last risk but cannot remove it. Only a backup protects you.

**Back up:** Settings, Data and backup, Download. On iPhone, the share sheet offers "Save to Files". The app reminds you when the last backup is old.

**Move between phone and laptop:** download a backup on one device, get the file across (AirDrop, iCloud Drive, e-mail to yourself), and choose *Merge* on the other. Merging keeps every attempt from both and never duplicates one. Do it in both directions and the devices are identical.

**Restore** replaces everything on the device with the backup. A copy of the previous data is kept first, so both kinds of import can be undone.

## Add or change content

Lessons are plain text files in `content/`, separate from the application code. No programming is needed: add a file, run `npm run validate`, and it appears in the table of contents, search, question bank, practice modes and analytics. The format is described in [CONTENT_GUIDE.md](CONTENT_GUIDE.md).

IDs are permanent. Progress refers to them, so never reuse or renumber an ID after publishing.

## How it is built

```
content/            lessons and questions as text (the only place to edit content)
scripts/            content compiler, validator, snippet checker, reports
src/content/        types and access to the compiled content
src/db/             IndexedDB schema, settings, backup and merge
src/engine/         mastery, analytics, spaced repetition, question selection, study plan
src/generators/     parameterised questions (deterministic from a stored seed)
src/algos/          algorithms shared by generators and visualisations
src/diagrams/       static figures drawn from data
src/viz/            interactive step-through simulations
src/pages/          screens
src/sw.ts           service worker: precaches every built file
tests/              unit and browser tests
```

React, TypeScript, Vite, Tailwind CSS, Dexie, Recharts, KaTeX, highlight.js, MiniSearch, ts-fsrs and Workbox. Fonts are bundled. Nothing is loaded from another server at run time.

### Data model

User data and content never mix. An attempt stores the question's ID, version and content hash, the seed of a generated question, and the text of the chosen and correct answers, so old attempts stay readable even if the question changes.

To change the database schema:

1. Never edit an existing `this.version(n)` block in `src/db/schema.ts`.
2. Add `version(n + 1)` with an `upgrade` that only adds or fills in fields.
3. Raise `SCHEMA_VERSION` and extend `migrateBackup` in `src/db/backup.ts` in the same way.
4. Add a case to `tests/persistence.test.ts` that opens a database made with the old version.

### Updates

A new version is downloaded in the background and used only after you accept it. The service worker never touches IndexedDB.

## About the textbooks

The Computer Systems book follows the chapter structure of Bryant and O'Hallaron, *Computer Systems: A Programmer's Perspective*, third edition, so that both can be read side by side. All text, figures and questions here are original. The section numbers were written from memory and **have not been checked against the book**; the app says so on the cover page.

This project is not affiliated with the authors or publishers of that book.
