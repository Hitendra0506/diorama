# Diorama

Understand a system, then see in plain words what each change did to it. One surface for both.
Agents read and write the map files; people read the picture.

Long-term: the shared memory and checkpoint of AI-driven development (understand, plan, build, review, run).
It does not run the agents, the tickets or CI.

## How to talk to me

Plain words, short, answer first. One recommendation, not a menu. Say "not verified" when it is not.

## What we are building now

Diorama is installed once and used on any project. In order of what depends on what:

1. Workspaces of several repos, setup, skills for users, and reviews of many pull requests
2. No text cut off, nothing overlapping
3. Each picture offers the diagram types that suit it, best one first
4. A richer Thing page, choices with trade-offs, and copies per tenant or environment
5. Richer 3D, and a live state table during a story

Designs and plans are in `docs/superpowers/`. Older ones there are history, not rules.

## Rules that must hold

- **The map never looks surer than it is.** A claim nobody has checked against today's code must say so.
- **If code already says it, link to it.** The map holds what code cannot say.
- **The core knows nothing about the web, or any one language.** Language knowledge lives in `lib/readers/`.
- **Hooks never get in an agent's way.** Errors end quietly, with exit 0.
- **The server answers this machine only**, and `lib/ask.cjs` can only read.
- **Fast:** `show` and the hook stay under 0.15s, `check` under 2s on a map of 200 parts.
- No runtime dependencies and no build step. Libraries are vendored in `lib/`.

## The ontology

Area, Thing, Part, Message, Rule, Story, Place. `docs/standard.md` defines them; `lib/ontology.js` is the one list
of types, fields and relations, and a test keeps the table in the docs equal to it. Only ever add fields within version 1. Projects extend it with `kinds` and `x-` fields.

## Where things are

| Path | What |
| --- | --- |
| `bin/diorama.cjs` | Every command |
| `lib/model.js` | YAML in, checked graph out. Runs in Node and in the browser |
| `lib/code.cjs`, `lib/readers/` | Map against code |
| `lib/fresh.cjs` | Which claims still match their code |
| `lib/work.js` | What an agent is doing on each step, read from what it does. Runs in Node and in the browser |
| `lib/review.cjs` | What changed, by part |
| `lib/hook.cjs` | What Claude Code calls as it works |
| `lib/ui/` | The page. Plain scripts sharing one global scope, loaded in the order set in `lib/server.cjs` |
| `old/` | Earlier versions. Never edit or copy from it |

## Testing

- `npm test` runs the unit tests in under a second. A hook runs them after each edit to `lib/` or `bin/`.
- `examples/diorama-itself` is Diorama's map of itself, and this repo's hooks can report to it. Keep it true as you build:
  `cd examples/diorama-itself && node ../../bin/diorama.cjs serve 4749`, then open the Work page.
- Build first. Run the browser tests once, when a piece of work is finished, not after each edit.
- Interface changes need the browser tests too: the `ui-check` skill.
- Changes to code reading or review need a real app: the `try-on-app` skill. Never test against a checkout without
  saying which commit it is at.

## Care

- **This repo is public.** Never commit a real app's map, code, paths, recordings or customer details, nor a personal folder
  name. Examples are made up: `examples/tiffin` is the main one.
- `dist/index.html` holds the source code behind each review. Never commit it.
- Never change a person's own app from here. Work on a fresh clone of it in the scratchpad.
- The code style is dense on purpose. Match it, and do not reformat lines you are not changing.
