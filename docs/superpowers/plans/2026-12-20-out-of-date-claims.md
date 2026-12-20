# Out-of-date claims Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The map knows which of its claims no longer match the code they were written about, and says so everywhere.

**Architecture:** `lib/ontology.js` becomes the one list of types and fields. `lib/fresh.cjs` works out, per claim, which code it
depends on and whether that code changed since a person checked it (`checked.yaml`) or since the map was written (`as_of`).
The command line, the hook and the page ask it; none decides for itself.

**Tech Stack:** Node 20+, plain JavaScript, git, `node:test`. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-20-understand-and-review-design.md`, steps 1 and 2 only.

## Global Constraints

- The map never looks surer than it is. When in doubt, "recheck".
- `show` and the hook under 0.15s, `check` under 2s on the sample app.
- The hook ends quietly on any error.
- `lib/ontology.js` and `lib/model.js` run in Node and in the browser.
- No accepting in bulk. Accepting from the page is step 3, not here.
- Match the dense code style.

## Decisions made here

- A move has no entry of its own: it is as fresh as the parts that make it.
- A part with no code link uses its nearest parent that has one.
- Words: "needs rechecking" on the page, `RECHECK` in the command line.

## Review Focus

- `as_of: 1234567` without quotes: YAML reads a number. Must be an error that says to add quotes, never a wrong commit. (Task 3)
- `as_of` names a commit this clone does not have: say so once in `check`; claims read "never checked", not "current". (Task 3)
- `#` at the start of a line inside a Python string is text, not a comment, so changing it counts. (Task 2)
- A link to a whole folder: adding a file to it counts as a change. (Task 2)
- A project with no git: every command still works. (Task 3)

---

### Task 1: One file for the ontology

**Files:** Create `lib/ontology.js`, `test/unit/ontology.test.cjs`. Modify `lib/model.js` (drop `PART`, `MESSAGE`, `KEYS`), `lib/server.cjs`
(load it before the model, scan it for icons, count it in `version()`), `bin/diorama.cjs` (`format`), `docs/standard.md`, `lib/ui/app.js` (draft tag on a place).

**Interfaces — Produces:** `{ TYPES, RELATIONS, PART, MESSAGE, KEYS, fieldTable() }`. `TYPES[type]` is `{ field: 'help' | '' }`.
`RELATIONS` is `[{ from, verb, to, many }]`. `KEYS[type]` is the list of field names. Global `ONTOLOGY` in the browser.

- [ ] Tests: `draft: true` is accepted on a place, story, step, move and plan; the field table inside `docs/standard.md` equals
  `fieldTable()`; every type named in `RELATIONS` exists in `TYPES`; the built page contains the icon for every built-in kind.
- [ ] Run, see them fail. Implement. Run, see them pass. Commit.

### Task 2: Fingerprints

**Files:** Create `lib/git.cjs` (`git`, `safe`, `blobs`, moved from `lib/review.cjs`), `lib/fresh.cjs`, `test/unit/fresh.test.cjs`. Modify `lib/code.cjs`.

**Interfaces — Produces:**
- `code(repo, { at }?)`: as today; with `at`, `bodies(ref)` reads that commit. Files and symbols are read once per instance.
- `fingerprint(text, file) -> string`, 12 hex characters.

- [ ] Tests, each comparing two texts: a blank line, trailing space or whole-line comment added → same; indentation changed → different;
  `# x` changed inside a Python `\"\"\"` string → different; `* 2` starting a JavaScript line → counts; moving a function within its file → same;
  a file added to a linked folder → different; `bodies` with `at` returns the old function.
- [ ] Fail, implement, pass, commit.

### Task 3: States, and what the command line and the hook say

**Files:** Modify `lib/fresh.cjs`, `lib/model.js` (`as_of` must be text), `bin/diorama.cjs`, `lib/hook.cjs`, the `refresh-map` skill, `README.md`, `docs/standard.md`.

**Interfaces — Produces:**
- `fresh(P, M) -> { refs(id), state(id), all(), check(id, by), stale(b), asOf }`. Claim ids are node, message and rule ids, and `story/<id>`.
- `state(id) -> { state: 'current'|'recheck'|'never'|'missing'|'stated', why?, changed?: string[] }`
- `stale(b)`: for an entry of `M.broken`, true when its story (or, with no story, its part) is `recheck` or `missing`.
- `checked.yaml`: `billing/retry: {code: …, says: …, date: 2026-12-20, by: …}`, one line each, sorted.
- Commands: `stale [area]` lists what to recheck. `checked <name>` records that one claim was read and is right.

- [ ] Tests: unchanged since `as_of` → never; changed → recheck and names the link; after `check` → current; code changes again →
  recheck; sentence changes → recheck; link gone → missing; no code → stated; a story is recheck when one of its parts is; a rule uses its
  test; a broken story whose code changed is `stale`; the two `as_of` cases and the no-git case above; the hook adds "trust the code" for a
  changed part and not for an unchanged one; `check` counts claims to recheck.
- [ ] Fail, implement, pass. Time `show`, the hook and `check` on the sample app. Commit.

### Task 4: The page

**Files:** Modify `lib/server.cjs` (`facts` gains `fresh: { id: {state, why, changed} }`), `lib/ui/app.js`, `lib/ui/space.js`, `lib/ui/style.css`. Create `test/stale.js`.

**Interfaces — Consumes:** `F.fresh`. **Produces:** `alarms()`, the broken rules whose story is still current, used everywhere the page warns today.

- [ ] Browser test with a doctored `/` response: a broken story that is `recheck` is not under "Needs you", puts no red mark on the map, and
  reads "This may be fixed. Recheck it"; a broken story that is not stale still shows as today; a `recheck` part shows "Needs rechecking" with the
  changed links; the side bar's "n to recheck" opens the list; works in the single-file page.
- [ ] Fail, implement, pass. Run the `ui-check` skill. Commit.

### Task 5: The sample app map

- [ ] Set `as_of: '1a2b3c4d'`, the commit it was written from. Against the latest main, run `stale`, then read the code for the Retry rule, the
  Retry part and both Retry stories, and record the ones that are right with `checked`. Commit. Open a pull request.
