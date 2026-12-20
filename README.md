# Diorama

A living map of a system. Agents read and keep the files. People read the picture.

> A system is things changing state, because parts pass messages, under rules.

## Try it

```
cd examples/sample-app
node ../../bin/diorama.cjs serve        # http://localhost:4747
```

`dist/index.html` is the same page as one file. It holds the map and the source code behind each review, so only send it to
people who may see that code.

`npm test` runs the unit tests. `CLAUDE.md` says how to work on this project.

## What you see

One map, read from left to right. People, then areas of work, then outside companies. The machines it all runs on stand
underneath. Each area shows the things it looks after, such as Invoice and Charge.

| To | Do this |
| --- | --- |
| Watch something happen | Pick a story. Numbers are messages; click one to see who sent what to whom |
| Step inside | Click an area, or a part that holds parts. You see what is in there and its neighbours, nothing else. Esc goes back out |
| Follow one thing | Click it. Only what touches it stays bright |
| Review what changed | Pick an agent or a pull request. What is different now comes first, the riskiest part on top, with the code one click away |
| See where an agent is | It stands on the part it is working on. Afterwards, "Watch where it went" plays it back |
| Ask about anything | Select it and press Ask, or `a`. A read-only Claude Code session answers from your code |
| See it in 3D | The 3D switch. Same map, same stories; messages fly. Drag to move, right-drag to turn |
| Make a sidebar wider | Drag its edge. Double-click to reset |

## Commands

```
diorama start               begin a map in this project
diorama format              the format, for an agent to read before writing
diorama show billing        a few lines about one area, part, thing, message or rule
diorama find charge         search
diorama impact redis        what a change or an outage touches
diorama check               mistakes, dead links, wrong states, broken rules
diorama stale               claims whose code changed since they were written or checked
diorama checked retry       you read the code, and this one claim is right
diorama gaps                what nobody has explained yet
diorama learn run.jsonl     turn a recording into a story
diorama change main..HEAD   put a pull request on the map
diorama coverage            which endpoints, jobs and pages no part claims
diorama did PART "..."      an agent says in one sentence what it changed there
diorama build               one HTML file
diorama hooks install DIR   tell Claude Code to use and keep the map
```

## Where things are

| Path | What |
| --- | --- |
| `docs/standard.md` | The format, the data model and the reasons behind both |
| `docs/plan.md` | What works, what does not yet, what comes next |
| `lib/ontology.js` | What a map can say: every type, field and relation |
| `lib/model.js` | Text in, checked graph out |
| `lib/fresh.cjs` | Which claims still match the code they were written about |
| `lib/code.cjs`, `lib/readers/` | Compares the map with the code |
| `lib/hook.cjs` | What Claude Code calls as it works |
| `lib/review.cjs` | Works out what changed, sorted by part, for agents and pull requests alike |
| `lib/ask.cjs` | Puts one question to Claude Code, which may only read |
| `lib/ui/` | The map you look at. `space.js` is the 3D view |
| `lib/three.min.js` | The pieces of three.js 0.187.0 the 3D view uses (MIT) |
| `test/overlaps.js` | Plays every story at four sizes and looks for anything hidden or overlapping |
| `test/anything.js` | Presses 700 things at random and reports anything that breaks |
| `test/space.js`, `test/contrast.js` | The same for 3D, and whether all text is readable in both themes |
| `old/` | Earlier versions |
