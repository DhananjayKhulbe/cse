# Progress

What exists, what has been checked, what has not, and how to continue. The counts come from `npm run coverage`; the table per chapter and section is in [CONTENT_COVERAGE.md](CONTENT_COVERAGE.md).

## Status in brief

- The application is complete and usable: reading, practising, exams, review, analytics, notes, backup, offline use and updates.
- All 243 sections of the three books are written. No chapter is an outline only.
- Every section has at least 10 questions of its own. The original goal was 10–15; almost all sections are at the lower end.
- Some checks were not possible in the build environment, above all on a real iPhone. They are listed under [Not tested](#not-tested).

| Textbook | Chapters | Sections | Lessons | Questions | Concepts | Flashcards |
|---|---|---|---|---|---|---|
| Computer Systems | 12 of 12 | 117 of 117 | 131 | 1,276 | 187 | 187 |
| Data Structures & Algorithms | 30 of 30 | 74 of 74 | 74 | 741 | 162 | 195 |
| Modern C++ | 28 of 28 | 52 of 52 | 52 | 520 | 108 | 157 |
| **Total** | **70** | **243** | **257** | **2,537** | **457** | **539** |

In addition there are 34 question generators (not included in the counts), 37 interactive simulations and 7 reference sheets.

## What is implemented

**Books.** Library, table of contents with progress and mastery per section, lessons with objectives, takeaways, formulas, flashcards and figures, prerequisites and related lessons, chapter summaries, chapter exams, bookmarks, notes, reading size.

**Practice.** Section practice, quick, mixed, daily challenge, custom quiz (books, chapters, difficulty, type, status, time limit), chapter exams, weakness practice, mistakes, bookmarks, spaced review and flashcards. Questions support crossing out, marking for later, hints, confidence, timing, keyboard control and an explanation of *every* choice. Nothing about the right answer is shown before it is submitted, and in an exam not before the end.

**Question bank** with search and filters, a page for each question with all earlier attempts, and variations of generated questions that can be repeated exactly from their seed.

**Progress.** Mastery per concept, lesson, chapter and book by a documented formula that cannot be raised by repeating one question; spaced repetition (FSRS); a daily plan with reasons; mistake journal; goals and streaks; analytics for any period with charts and tables. Empty states stay empty: no invented numbers.

**Data.** Everything is saved in IndexedDB at once. An interrupted session continues where it stopped, including the choice not yet submitted. Export, restore and merge of backups, each with undo. Schema version 2 with a tested upgrade from version 1.

**App.** Installable, works offline from the first complete visit, shows whether everything is stored, and offers updates instead of applying them unasked.

## What was tested

| Check | Command | Last result |
|---|---|---|
| Types | `npm run typecheck` | no errors |
| Unit tests: engine, analytics against hand-computed values, generators against independent solutions, persistence, migration, backup, content rules, every figure | `npm test` | 245 of 245 |
| Production build | `npm run build` | succeeds; one warning about chunk size is suppressed by a raised limit |
| Browser (Chromium): answering, recovery, exam, offline with the server stopped, update, backup between two devices, search and notes, no foreign requests, all screens at desktop, iPhone 13 and 320 px | `npm run e2e` | 11 of 11 |
| Every lesson, chapter, sheet and simulation at 390 and 320 px | `node tests/e2e/lessons.mjs 390` | 442 pages, no problems |
| Code and calculations in questions and lessons | `npm run verify:snippets` | 384 programs run, 402 calculations, 213 lesson snippets and 65 lesson test programs compiled, 0 failures |

About 31% of the written questions have an answer checked by a program. The others were checked by reading only. **Mistakes in them are possible**; if an explanation does not convince you, trust your own test program.

## Not tested

- **A real iPhone or iPad, and Safari in general.** The phone layouts were tested in Chromium with the size and touch settings of an iPhone 13. Adding to the Home Screen, safe areas, the share sheet for backups, and storage in the installed app follow the documentation but were never seen on a device. Do the four steps under "Install on iPhone" in the README once, and export a first backup early.
- **Publishing.** The GitHub Pages workflow and the Cloudflare settings have not been run. The build itself was tested locally at a domain root and in a subfolder (`/cse/`), in both cases also with the server switched off.
- **Long use.** Speed with years of attempts was not measured.
- **Firefox.** Not run.

## Known limits

- **Section numbers of the systems book are unverified.** They follow the third edition of *Computer Systems: A Programmer's Perspective* from memory. The book was not available for comparison. The app says so on the cover page. If a number differs from your copy, change `@section` or `@ref` in the lesson and the line in `content/systems/toc.md`, but never `@id`.
- **Originality.** The lessons were written without the book at hand. All twelve systems chapters were then reviewed for examples that resembled well-known textbook ones, and those were replaced by own programs, own numbers and real compiler or tool output. Standard facts remain, of course, and so does Y86-64 in chapter 4, the teaching instruction set by Bryant and O'Hallaron, since the chapter is about it. If you recognise something, replace it.
- **Measurements** in the lessons come from one cloud machine (4 cores, Intel server processor, gcc 13.3 on Linux). Other machines give other numbers.
- **Distribution of questions.** 3% are easy and 60% hard or above, as requested for an advanced learner. "Diagram interpretation" has only 3 questions of its own type, "challenge" 15.
- Some neighbouring questions train the same idea with a different twist. Clear duplicates were removed with a similarity search, but only the most similar pairs were compared by hand.
- The first download is about 5 MB including all lessons and fonts.

## How to continue

1. `npm install`, then `npm run dev`. Read [CONTENT_GUIDE.md](CONTENT_GUIDE.md) for the lesson format.
2. More questions: add `## q11` and following to the section's file in `content/`. Good candidates are the sections with exactly 10 questions that you find hardest in practice. Afterwards run `npm run validate`, `npm run verify:snippets -- <lesson id>` and `npm run coverage`.
3. With the textbook at hand: compare `content/systems/toc.md` with its table of contents, correct differences, and then remove the note about unverified numbers at the top of that file.
4. Challenge problems: at present 15. The type `challenge` counts most for mastery, so new ones should be worth 5 minutes of thought.
5. Before publishing a change: `npm run build`, `npm test`, `npm run e2e`.

Rules that must not be broken: IDs of lessons, questions and concepts are permanent, and an existing database version in `src/db/schema.ts` is never edited. Both are explained in the README.
