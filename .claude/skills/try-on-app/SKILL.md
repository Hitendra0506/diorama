---
name: try-on-app
description: Use when a change to Diorama's code reading, review, hooks or model needs testing on a real application, such as the sample app
---
# Try Diorama on a real app

1. Make a fresh clone in the scratchpad. Never use or change the person's own checkout, which may be old or in use:
   `gh repo clone Hitendra0506/sample-app <scratchpad>/app/latest -- -q`
2. `cd examples/sample-app` and `export DIORAMA_REPO=<scratchpad>/app/latest`.
3. Run `check`, `coverage` and `gaps`, and time them.
4. Review several recent merged pull requests, not one picked because it works.
   For each: did the changes land on the right parts, and how much was not on the map?
5. To test the hooks, run `hooks install` on the clone only.
6. Report the commit, the numbers, and what was wrong. Delete any `changes/` file you made only for the test.
