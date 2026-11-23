---
name: verify
description: Prove a change works end to end in this project, not just that it compiles. Use after implementing a feature or fix, before saying it's done.
---

# Verify

1. Run `make check` and fix anything it reports.
2. Exercise the change the way a user would:
   - Web UI: start `make dev` (if it isn't running), open the page, click through the flow, take a screenshot.
   - API: call the endpoint with curl and show the response.
   - CLI/library: run it on a real input and show the output.
3. Check one edge case from docs/SPEC.md's definition of done.
4. Report what you ran and what you saw. If something couldn't be verified, say so plainly.

<!-- Edit this file with the project's real verification steps once they're known. -->
