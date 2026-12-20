---
name: refresh-map
description: Use when a Diorama map may be behind its code, when diorama check fails, or before relying on a map for a review or demo
---
# Bring a map up to date

A link that opens proves the code exists, not that the sentence beside it is true. `diorama check` passing is not enough.

1. Fix on the commit you are checking against, and say which one. Point `DIORAMA_REPO` at a fresh checkout of it.
2. Run `diorama check` and fix what it reports.
3. Run `diorama stale`. It lists every claim whose code changed, with the links that changed. `diorama stale billing` is one area.
4. For each changed part, read the code and test every sentence: `does`, `why`, `moves`, `when`, its rules, and the stories through it.
   Start with rules about money and access, and with anything the map calls broken.
5. Correct what is wrong. Then run `diorama checked <name>` for each claim you read and found right, one at a time, never in a loop.
   If you cannot tell, mark it `draft: true`. Never guess a `why`.
6. Report: the commit, how many parts you read, how many were wrong, and which you did not get to.
