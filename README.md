# Diorama

**See your system. Then see what each change did to it.**

AI writes code faster than anyone can keep it in their head. Diorama is a living map of one system, kept beside its code.
Agents read it before they work and keep it up to date after. You read the picture.

![The map of a food delivery app: people, areas of work, outside companies, and the machines underneath](docs/pictures/map.png)

> A system is things changing state, because parts pass messages, under rules.

Every picture here is **Tiffin**, a made-up food delivery app in `examples/tiffin`. The agent in the pictures is pretend too.

## Try it

```
cd examples/tiffin
node pretend-agent.cjs                  # optional: puts a pretend agent to work, for an hour
node ../../bin/diorama.cjs serve        # http://localhost:4747
```

No install, no build and no account. It needs Node, and answers your machine only.
In your own project, run `diorama start`, then `diorama hooks install .` so Claude Code uses and keeps the map.

## Watch something happen

Pick a story and play it. Each number is a message. You see who sent it, what it carried, and what changed state because of it.

![Step 6 of a dinner order: the kitchen gets a ticket](docs/pictures/story.png)

## Follow an agent at work

What it is doing now, what is next, which parts it touches, and the one thing that needs you. The stage is read from what the
agent does. "Finished" is the agent's word, so what the tests said is shown beside it.

![A live graph of an agent splitting a bill: goal, milestones, steps, helpers, and the parts they touch](docs/pictures/work.png)

## Review a change in plain words

What is different now, part by part, with the rules it must not break. The code is one click away.

![Pull request 42 on the map, with a sentence for each part it changed](docs/pictures/review.png)

## Walk around it

The same map as a small world. A block has a floor for each part inside it, and is wider the more is connected to it.
Drag to turn, scroll to move in and out, right-drag to move across.

![The food delivery app as a 3D world](docs/pictures/world.png)

## One map, fifteen diagrams

Nobody draws these. They all come from the same few text files, so they cannot disagree with each other.

![The library of diagrams](docs/pictures/library.png)

| | Diagram | The question it answers |
| --- | --- | --- |
| **The big picture** | System context | Who uses it, and whom does it depend on? |
| | Map | What are the main areas, and what do they say to each other? |
| | What runs where | Which machines are there, and what runs on each? |
| | 3D world | Where is most of the system? Which parts are big or busy? |
| **Up close** | Modules and seams | What goes in, what comes out, and what can be swapped? |
| | Building blocks | What is each thing made of, and what does it belong with? |
| | Life of a thing | Which states can it be in, and who moves it on? |
| | Who changes what | Which parts make, change or hear about each thing? |
| | Things | What does the system keep track of, and where is it stored? |
| **In motion** | Sequence | What happens, in which order? |
| | What if | Where can it go differently, and how does that end? |
| | Data flow | Who sends news of this thing, and who hears it? |
| **Change and work** | Ripple | If this stops or changes, what feels it? |
| | Pull request | What did it change, and who may notice? |
| | Work | What is the agent doing, and does it need me? |

| | |
| --- | --- |
| ![](docs/pictures/context.png) **System context** | ![](docs/pictures/runs.png) **What runs where** |
| ![](docs/pictures/inside.png) **Modules and seams** | ![](docs/pictures/blocks.png) **Building blocks** |
| ![](docs/pictures/states.png) **Life of a thing** | ![](docs/pictures/sequence.png) **Sequence** |
| ![](docs/pictures/whatif.png) **What if** | ![](docs/pictures/journey.png) **Data flow** |
| ![](docs/pictures/ripple.png) **Ripple** | |

## It says when it is not sure

A claim nobody has checked against today's code says so. When the code under a claim changes, the claim is marked until somebody
reads it again. `docs/plan.md` lists what does not work yet.

## Getting around

| To | Do this |
| --- | --- |
| Step inside | Click an area, or a part that holds parts. You see what is in there and its neighbours, nothing else. Esc goes back out |
| Follow one thing | Click it. Only what touches it stays bright |
| See its messages move | Point at a box. They show what it sends, not live traffic |
| See where an agent is | It stands on the part it is working on. Afterwards, "Watch where it went" plays it back |
| Ask about anything | Select it and press Ask, or `a`. A read-only Claude Code session answers from your code |
| Send somebody one diagram | Copy the address. It opens on the same diagram, on a machine that serves the same map |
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

`dist/index.html`, made by `diorama build`, holds the map and the source code behind each review. Only send it to people who may
see that code.

`npm test` runs the unit tests. `CLAUDE.md` says how to work on this project.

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
| `lib/ui/` | The page. `space.js` is the 3D view, `diagrams.js` the library of diagrams |
| `examples/tiffin` | The made-up app in the pictures |
| `lib/three.min.js` | The pieces of three.js 0.187.0 the 3D view uses (MIT) |
| `test/overlaps.js` | Plays every story at four sizes and looks for anything hidden or overlapping |
| `test/anything.js` | Presses 700 things at random and reports anything that breaks |
| `test/space.js`, `test/contrast.js` | The same for 3D, and whether all text is readable in both themes |
| `test/diagrams.js` | Draws every diagram for everything it can show, and looks for overlaps |
| `old/` | Earlier versions |
