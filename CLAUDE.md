# Diorama

Understand a system, then see in plain words what each change did to it. One surface for both.
Agents read and write the map files; people read the picture.

Long-term: the shared memory and checkpoint of AI-driven development (understand, plan, build, review, run).
It does not run the agents, the tickets or CI.

## How to talk to me

Plain words, short, answer first. One recommendation, not a menu. Say "not verified" when it is not.

## What we are building now

`docs/superpowers/specs/` holds the current design. Nothing in it is built until I approve it.
3D, chat and the visuals are frozen: fix bugs there, add nothing.

## Rules that must hold

- **The map never looks surer than it is.** A claim nobody has checked against today's code must say so.
- **If code already says it, link to it.** The map holds what code cannot say.
- **The core knows nothing about the web, or any one language.** Language knowledge lives in `lib/readers/`.
- **Hooks never get in an agent's way.** Errors end quietly, with exit 0.
- **The server answers this machine only**, and `lib/ask.cjs` can only read.
- **Fast:** `show` and the hook stay under 0.15s, `check` under 2s on the sample app.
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
  saying which commit it is at. The sample app's local folder is often behind GitHub.

## Care

- `examples/sample-app` and any `dist/index.html` contain private details of a real app, including source code.
  This repo stays private while they are in it. Never publish or send them.
- Never change the sample app from here. Work on a fresh clone of it in the scratchpad.
- The code style is dense on purpose. Match it, and do not reformat lines you are not changing.
