---
name: try-on-app
description: Use when a change to Diorama's code reading, review, hooks or model needs testing on a real application
---
# Try Diorama on a real app

1. Ask which app to use, or pick a public open source one. Make a fresh clone in the scratchpad. Never use or change the
   person's own checkout, which may be old or in use.
2. Keep the map in the scratchpad too. Never add a real app's map, code, paths or recordings to this repo: it is public.
3. Run `check`, `coverage` and `gaps`, and time them.
4. Review several recent merged pull requests, not one picked because it works.
   For each: did the changes land on the right parts, and how much was not on the map?
5. To test the hooks, run `hooks install` on the clone only.
6. Report the app, the commit, the numbers, and what was wrong.
