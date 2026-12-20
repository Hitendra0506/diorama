# Understand and review, on one surface

Status: waiting for approval. Nothing here is built yet.

## Why

A person learns a system from the map. When a change lands, the same map says what is different, and accepting the change
keeps the map true. Upkeep happens inside a review they were doing anyway.

Measured on the sample app at `5e6f7a8b`, 20 Dec 2026, with a map that described `1a2b3c4d` (197 commits earlier):

- 126 of 185 parts had changed code. `check` reported one problem, a renamed function.
- The map's top alert described a bug that was already fixed.
- Of the last 18 merged pull requests, the demo one (#42) was the best case: 96% of its changed lines landed on a part.
  The eight others that touched mapped parts landed 10% to 60%. The rest is mostly screens no part links to, helper functions
  beside linked ones, and schema files.

## Goals

1. A claim whose code changed never looks current.
2. A review shows each claim before and after, and one click accepts it into the map.
3. Every changed line is somewhere on the review, including what the map does not know.
4. A new project is useful with a shallow map: areas, main things, 3 to 5 stories.

**Not now:** comparing a plan with what was built, production data, new visuals, other editors.

**It has failed if** people must hold separate sessions to keep the map right, or click accept without reading.

## Approaches

| | Trade-off |
| --- | --- |
| Map everything first | Full picture at once, but hundreds of claims nobody checked |
| Map only what changes | Cheap and accurate, but a newcomer sees blanks |
| **Start shallow, deepen as people look and as changes land** | Some places say "not explored yet". Proposed, not yet confirmed by Hitendra |

## The claim

Everything the map says is a claim: a part's `does`, a move, a rule, a story. One shape serves today's map, a built change
and, later, a planned change, so they can be compared.

```
about     billing/retry            says     does | why | move | rule | story
evidence  the code links, and a test if there is one
checked   the commit, a fingerprint of the linked code, a fingerprint of the sentence, who, when
```

Claims are not typed by hand. The sentences stay in the area files. What was checked lives in `.diorama/checked.yaml`, one
line per claim, written by the tool and sorted, so git merges it well.

**States, always worked out:** current (both fingerprints match) · recheck (either differs) · never checked · missing (the link
does not open).

- The fingerprint covers the linked functions without blank lines, trailing space or comments on lines of their own. Indentation
  counts, because in Python it changes meaning. Moving a function is not a change; reformatting it may be.
- **Which code a claim depends on:** a part uses its own links. A move uses the parts that make it. A rule uses its test and the
  parts that send the message it checks, or else its thing's shape. A story uses the parts it passes through. A claim with no
  code behind it, such as a person or an outside company, is "only stated" and never goes stale.
- **A check belongs to the code, not to a branch.** Accepting on a pull request stores the fingerprint of that code. If it merges, the
  claim is current on main. If it never merges, main's code differs and the claim reads "recheck".
- **First day:** nothing has been checked, so nothing is hidden. Alerts stay on top until their code changes after a check, or after
  the commit the map was written from (`as_of` in `diorama.yaml`, set by `diorama start`).
- **The older marks stay.** "Found in code" and "seen running" say what evidence exists; these states say whether it is still fresh.
  Accepting a claim clears its `draft`.
- A story is current only if every part it passes through is. A problem found by a story that is not current reads
  "may be fixed, recheck", and leaves the top of the page.
- A rule with a `test` says whether that test exists and its last known result. Diorama reads results from a JUnit file.
  It does not run tests. The file's place is `read.tests` in `diorama.yaml`; a test matches by file and name, and a result older than
  the rule's code reads "not run since it changed". Today a rule's `test` link is not even checked to exist.

## The review

```
Retry                                            [Looks right] [That's wrong]
  was   sends the saved amount
  now   sends only what is still owed
  rule  Never charge more than is owed           ✓ test passed
```

- Two different things, kept apart. `diorama did` stays what it is: a note on what is different, kept with the change. New is
  `diorama propose <name> <field> "..."`, a replacement sentence for one claim. Most changes need only the note.
- Until a person accepts, the map keeps the old sentence and shows the proposed one beside it.
- **Looks right** marks the claims checked and writes any proposed sentence into the area file, changing only that text, so comments
  and layout survive. **That's wrong** asks for a few words and leaves a note on the part, so whoever works there next gets it. Nothing is ever accepted by default or in bulk.
- **Not on the map** is grouped, not dumped: first with the part that shares the file, then by folder. No call graph for now.
  Each group offers "belongs to…", "new part" and "not important". The last is saved as a path under `ignore` in `diorama.yaml`.
- Test files are listed with their line counts, and a function cut at 220 lines says so and opens in full.

## Ontology, and how it grows

Area, Thing, Part, Message, Rule, Story, Place stay the core. The field list, the relations between the types and the help text
move into one file, `lib/ontology.js`. The checker, `diorama format` and the page all read it, so they cannot disagree.
Projects keep extending it with `kinds` and `x-` fields.

**Readers** are how other languages join. A reader is a program: JSON in, JSON out, giving symbols, shapes and state changes.
Python's already gives shapes and state changes. Symbols stay in-process for every language, because the hook needs them in 0.15s.
`code.cjs` names the Python reader directly today; a small table by file ending replaces that. TypeScript comes next, because 336 of the sample app's files are TypeScript.

## Technology

Measured, not guessed:

| | Time | Where it went |
| --- | --- | --- |
| Build the map | 36ms | our JavaScript |
| `check` | 1.7s | 1.5s in the Python reader. Parsing itself is 0.3s; the rest is repeated walking |
| Review of 400 files | 7.8s | 7.4s starting `git` 1,201 times. **Now 0.5s with 5 calls** |
| Hook | 0.09s | about 0.05s is Node starting |

- **Stay on JavaScript and Node.** The same `model.js` runs in the command line, the hooks and the page. In Go or Rust it would be
  written twice, or shipped as WebAssembly, to save milliseconds nobody waits for.
- **Types:** add them as checked comments (JSDoc and `tsc --noEmit`), which keeps "no build step" and runs in the browser as is.
- **Reading code:** tree-sitter, through WebAssembly, for TypeScript and later languages. Its own docs call this considerably
  slower than native, so measure it on the sample app before settling. Keep Python's own parser for Python.
- **Revisit Rust or Go for a reader only** if reading a real project stays over 2s after caching by file. A reader is a
  separate program, so that swap touches nothing else.

Limits to hold: hook and `show` 0.15s, `check` 2s, review of 400 files 1s.

## How we will know

Ten real pull requests, half with Diorama and half with a normal diff and a summary. Note review time, problems found, and
minutes spent on the map. Keep going if it finds things the summary misses, and the map has fewer wrong claims at the end
than at the start without separate upkeep. Otherwise it stays a personal tool.

## Order

1. `lib/ontology.js`. One fix comes with it: the docs allow `draft` on anything, but the checker refuses it on places, stories,
   steps, moves and plans. The docs win.
2. Fingerprints, states, and alerts that respect them
3. Before and after, accept and reject
4. Sort what is not on the map
5. Rules read test results
6. `diorama start` asks an agent for a shallow map, and unexplored places say so
7. TypeScript reader

## Left to the builder

File layout inside `lib/`, the exact line format of `checked.yaml`, and wording on the page within the tone of what is there.
