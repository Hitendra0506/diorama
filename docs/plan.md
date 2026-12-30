# Plan

## Works today

- The format, with a strict checker that suggests the right word.
- One map with stories, what-ifs, things and their states, the machines underneath, plans and code changes.
- Two-way talk: leave a note on a part, and the next agent to touch it gets it. Agents can ask, you answer on the map.
- A Work page: a live graph of what an agent is doing. One line says the stage, the step, the part, and whether it needs you.
  Below it are the goal, milestones, steps in order, helpers and the parts they touch. The stage (planning, building, testing,
  reviewing) is read from what the agent does. "Finished" is the agent's word, so what the tests said is always beside it.
- A Things page: what each thing stores, which parts change it and when. A thing can be made of smaller things.
- A Diagrams page: one map drawn 15 ways, from system context to the life of one thing, each named by the question it answers.
- Hooks for Claude Code. They tell an agent what a part promises the first time it opens it, show where it is, and ask for
  upkeep when the map falls behind. They read the Read and Edit tools, and shell commands such as `sed -n 10,90p file`.
- One review screen for agents and pull requests: what is different now, by part, with the code folded under it.
- Ask: a question about whatever is selected goes to a read-only Claude Code session in your project.
- Step inside any area or part, on the flat map and in 3D.
- 3D is a small world: drag to turn, scroll to move in and out, right-drag to move across. A block has a floor for each part inside it
  and is wider the more is connected to it. Platforms are containers. Messages move in stories, and when you point at a box. They show what it sends, not live traffic.
- A reader for Python that finds real state changes and compares them with the map.

## Does not work yet

- Ask works with Claude Code only. Hooks for Codex are written from its documentation, and have not been tried with Codex.
- Time in each stage counts from when the hooks were installed. Reading its own changes counts as reviewing only after a test run.
- A step's files are known from the edit tools. A file changed by a shell command is only found when the agent stops.
- Other languages get link checks only. No state changes are found in TypeScript, Go or anything else.
- A rule such as `only_from` is checked against the map, not against calls in the code.
- A link to the code proves the code exists, not that the sentence beside it is right. In the sample app, a second reader
  checked 40 risky claims: 20 were right, 15 said too much and 5 were wrong. They are fixed, but expect the same elsewhere.
- Recordings must be written as our own lines. There is no OpenTelemetry importer.
- Several people editing at once. The files are plain text, so git merges them, and nothing more.
- Nobody has measured whether the map makes agents better at changing code.

## Next, in order

See `docs/superpowers/specs/2026-12-20-understand-and-review-design.md`: claims that know when they are out of date, a review that
updates the map, and then ten real pull requests to find out whether it helps.

Later: compare a plan with what was built, then production evidence through an OpenTelemetry importer.
