# Backlog

What is still to do for MedSyntax (EDITOR) and MedSyntaxMulti (WORKSPACE): known risks, tests, code quality, architecture, docs and ideas. Tick an item off (or remove it) when it is done, and add the finished feature to [FEATURES.md](FEATURES.md).

Each item starts with its priority: **P1** do next, **P2** soon, **P3** when there is time. Give a new item a priority too.

## Known risks: # references
Not covered by the WORKSPACE's references between items (REF in `product-development/workspace-ux.md`):
- [ ] **P1** `#` numbers that aren't seen as references (`#1[tiab]`, ranges as `#1-#3`) are not rewritten, so they silently point to the wrong line after a move
- [ ] **P2** In existing links, and in a strategy pasted from elsewhere, `#1` means item 1, also if it meant another line. A strategy pasted below other items refers to the wrong ones
- [ ] **P2** The browser's own undo (Cmd/Ctrl+Z) in a query box or scope edit may not work well after a rewrite, and can bring old numbers back (not tested)
- [ ] **P3** Once Undo is no longer possible, a missing reference (`#2?`) can only be retyped
- [ ] **P2** Copy full query doesn't check the combined query against a database: length limits and field syntax can still make it invalid
- [ ] **P3** A chip's tooltip can't be reached with the keyboard, and only its number and colour link it to its card. Not tested with a real screen reader
- [ ] **P2** Apostrophes count as quotes (intended, see Syntax checks): `Crohn's` makes a referenced query "unbalanced", and text between two apostrophes is quoted, so a `#1` in it is no reference
- [ ] **P3** After over 100 changes in 10 seconds in Safari, or 200 in Chrome, the link lags behind until the browser allows a change again (`createLinkWriter` retries every second); a reload in that time gives an older, but consistent, list
- [ ] **P2** WebKit can stop loading an item's scripts during quick changes; the item now loads again at once (at most three times), but why WebKit stops the loads is not fixed

## Testing
- [ ] **P2** Run Playwright tests in GitHub Actions
- [ ] **P3** Bombadil: more properties for the EDITOR and the WORKSPACE (Back and Forward restoring the query; warnings that match the query beyond brackets and quotes)
- [ ] **P3** Bombadil: more exploration in parallel, with the experimental `bombadil browser fuzz` (`--parallelism`, `--swarm`, short runs with `--time-limit-run`; `bombadil browser shrink` for a failing trace). First a trial by hand (EDITOR at parallelism 4, WORKSPACE at 3, 10 minutes each, nothing else running): CPU and memory, false timing violations (`linkFollowsItems`), whether `--reproduce` still replays. Then npm scripts `bombadil-fuzz` and `bombadil-fuzz-workspace` (the current scripts stay for `/.test-everything`), traces in a git-ignored folder, maybe a skill `/.bombadil-fuzz`, and CLAUDE.md updated. Not part of `/.test-everything`. To decide: how long a run (10 or 30 minutes, overnight), and both pages or the WORKSPACE first
- [ ] **P1** Diagnose excessively long tasks while a user runs the software and edits queries (EDITOR and WORKSPACE): find what blocks the page and why, e.g. with the browser's performance profiler and long queries or many items. `infra/timing-marks.js` and the Bombadil timing budgets already measure some waits

## Code quality
- [ ] **P3** Remove or reduce commented-out `console.log` calls

## Architecture
The open points of the JavaScript's structure. The details are in [Open points](architecture-plan.md#open-points) of the architecture plan; when one is done, update both lists.

- [ ] **P3** Split `editor/item-keyboard.js` into the keyboard tree, its marker and the scope edits of an item
- [ ] **P3** Split `workspace/workspace.js`, still the whole view of the WORKSPACE, into modules
- [ ] **P2** Remove the copy of the structure rules of `core/rules/` in `references.js` (`hasUnbalancedSyntax`)
- [ ] **P3** Replace the objects around the exports (`MedsyntaxParser`) with plain named exports, file by file

## Docs / housekeeping
- [ ] **P2** Change the issue link in the WORKSPACE's work-in-progress warning (now `tedoutlook/medsyntaxqa/issues`, temporary) to the final issue page, like the header's "Report an issue" link

## Ideas
- [ ] **P3** Database choice in the EDITOR opened directly
- [ ] **P3** Database checks while a scope edit is open (now they follow when the edit is accepted)
- [ ] **P3** The MedSyntax Framework's check for empty brackets, which was left out
- [ ] **P3** Undo/redo for scope edits
- [ ] **P2** Test the WORKSPACE with a real screen reader (VoiceOver, NVDA)
- [ ] **P3** Working offline once loaded: editing items that are already loaded works without a network, but adding, moving or repairing an item loads its EDITOR in an iframe again, and so does a reload. With no service worker, that depends on the browser's HTTP cache (GitHub Pages: about 10 minutes), so offline the card can show "This query didn't load." (its query stays in the list and the link). A service worker that caches the site's files would fix it. To decide: how it fits the versioned deploys (`deploy/version-site.js`), so an old version never stays cached, and how to test it (Playwright offline mode). Not tested offline yet
