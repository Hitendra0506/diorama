---
name: ui-check
description: Use after changing anything in lib/ui or lib/server.cjs, or the shape of what the model gives the page
---
# Check the page in a browser

The scripts in `test/*.js` are Playwright functions taking `page`. They expect http://localhost:4747.

1. From `examples/sample-app`, start `node ../../bin/diorama.cjs serve 4747` in the background. If the port is taken,
   use another one, and run copies of the scripts with the port changed.
2. Run each with the Playwright tool that runs code from a file: `overlaps.js`, `anything.js`, `space.js`, `contrast.js`.
   They are independent, so run them at the same time in separate browser contexts.
3. Pass means no errors, every count in `overlaps.js` is 0, and `bad` is empty in `contrast.js`.
4. Take a screenshot of what you changed, in light and dark, and look at it.
5. Stop the server you started.
