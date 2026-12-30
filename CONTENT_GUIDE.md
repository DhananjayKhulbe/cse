# Writing content

One lesson is one Markdown file, `content/<book>/ch<NN>/<id>.md`, where `<book>` is `systems`, `algorithms` or `cpp`. The chapter's sections are listed in `content/<book>/toc.md`. A section without a file is shown as an outline entry.

After editing:

```bash
npm run validate          # structure, IDs, links, tags, figures
npm run verify:snippets   # run code and calculations; add an ID to limit it: … -- sys-2.4
npm run coverage          # update CONTENT_COVERAGE.md
```

## File layout

```
@id: 2.1a                      permanent; becomes sys-2.1a, dsa-2.1a or cpp-2.1a
@section: 2.1                  optional; default is the id without its letter
@title: Byte order
@ref: 2.1.1–2.1.3              optional; shown to the reader
@minutes: 7                    optional; otherwise estimated from the length
@concept: byte-order | Byte order | One-sentence definition. | prerequisite-1, prerequisite-2
@related: sys-11.3 | Why it is related

# Objectives
- Three to five things the reader can do afterwards
# Lesson
Text with **bold**, `code`, $inline math$, $$display math$$, tables, ## headings and code fences.
# Takeaways
- Two to five sentences worth remembering
# Formulas
- Name :: body :: note
# Flashcards
- Front :: Back
# Questions
(see below)
```

A concept is declared exactly once, in the lesson that teaches it, and is then available as a question tag everywhere. Mastery and spaced repetition work per concept.

Callouts: start a line with `:::insight Title`, `:::mistake Title`, `:::example Title` or `:::deep Title` and close with `:::`. `deep` is collapsed until opened.

## Figures

```
::fig bits {groups:[{bits:'1011',label:'B',tone:'accent'}],caption:'Text under the figure.'}
::fig viz-cache {}
```

The second word is a component listed in `src/diagrams/names.ts`. The braces hold its properties as a JavaScript literal. Static figures: `flow`, `bits`, `mem`, `cells`, `graph`, `tree`, `layers`, `timeline`, `growth`, `frames`, `seq`, `list`, `hw`, `cachegeom`, `sets`. Names starting with `viz-` are interactive. The files in `src/diagrams/kit.tsx` and `src/viz/` show the available properties; the tones are `accent`, `good`, `bad`, `warn`, `dim`, `teal`, `orange` and `plain`.

## Questions

````
## q01 | medium | trace | byte-order, bits-context | 90
What does this print?
```c
unsigned x = 258;
printf("%d", *(unsigned char *)&x);
```
= `2`
~ optional: why this is right
- `1`
~ required: why this is wrong
- `258`
~ …
- `0`
~ …
? optional hint
! Explanation, shown after answering.
@run
````

- Header: ID, difficulty (`easy`, `medium`, `hard`, `veryhard`, `challenge`), type, concept tags with the main one first, and optionally the expected time in seconds.
- Types: `concept`, `trace`, `output`, `ub`, `debug`, `complexity`, `memory`, `calc`, `select`, `proof`, `diagram`, `edge`, `scenario`, `asm`.
- Four or five choices. They are shuffled, so never write "the first answer" or "all of the above".
- In the stem, start list items with `* `, because `- ` begins a choice.
- Avoid making the right answer the longest one. The validator reports a bias.

### Let the computer check the answer

- `@run` compiles the first code fence, runs it and compares the output with the right choice.
- `@run: printf("%d", f(3));` adds these statements as `main`. This also works for a `` ```asm `` fence: the code becomes the function `f`.
- `@calc: 2**14` evaluates a JavaScript expression and compares it with the first number of the right choice. `@calc: expr => value` compares it with `value`.

In lessons, every `` ```cpp `` fence is compiled. Mark fragments as `` ```cpp frag `` and intentionally wrong code as `` ```cpp bad ``.

### Changing a published question

Keep the ID. For a small correction change nothing else. If the meaning changes, add `@v: 2`; earlier attempts then show that they refer to an older version. To retire a question, delete it: its attempts remain in the history. Never give an old ID to a new question.

## Question generators

A generator in `src/generators/` produces a new variation from each seed. Register it in the array of its file, tag it with existing concepts, build wrong answers from specific mistakes, and add an independent calculation of the answer to `tests/generators.test.ts`; the test fails without one.

## Reference sheets

Each file in `content/reference/` is a sheet: `# Title` on the first line, `> summary` on the second, then Markdown.
