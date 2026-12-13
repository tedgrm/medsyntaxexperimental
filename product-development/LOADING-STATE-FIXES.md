# Plan: fixes for the WORKSPACE cards' loading state

Status: started on 2026-12-13 on `feature/loading-state-fixes` (worktree `.claude/worktrees/loading-state-fixes`), branched from local `main` (Q12, confirmed by the user). Steps 1 to 4 are done; the tests (step 5) have not run yet.

This file isn't committed yet: it was written on `feature/bombadil-fuzz` and left untracked. Commit it on the new branch (Q12), or delete it once the work is done.

## Why

Commit `0a9aebb` ("Show a loading state in each WORKSPACE card", only on local `main`, not on `origin/main`) made two Playwright tests fail every time from that commit on. They pass on the commit before it, `7c98544`.

1. `playwright/workspace-ux.spec.ts:678`, "Edit opens the box: also when it is open, collapsed, or still loading", Firefox: **a race in the test, not caused by the cover itself.**
   - The test clicks "Collapse query 2" and then, at once, "Edit query B".
   - After the collapse, item A's card shrinks by 92 px, because A's query box hides once the focus has left it. That takes a message from item A to the WORKSPACE and back.
   - In Firefox, the card shrinks just after Playwright has checked that the button holds still. The trace shows the click at (1712, 503), where the button was, which by then is item D's iframe. So D got the focus, and B stayed collapsed.
   - Users don't click within milliseconds, so they aren't affected.
2. `playwright/script-loading.spec.ts:312`, "what was typed in an empty item that is still loading stays", Firefox and WebKit: **the cover hides an item's query box.**
   - An empty item whose modules are slow shows its EDITOR page and query box within about 200 ms.
   - From `0a9aebb` on, the "Loading…" cover goes over it after 300 ms.
   - Firefox and WebKit then stop drawing the covered iframe's frames, so Playwright waits forever for the box to settle. After 20 s, the card says "This query didn't load."
   - Chromium passes because it clicks before the 300 ms are up.

Also flaky: `playwright/workspace-loading.spec.ts:45`, "shows Loading… when an item loads again, here after moving it". It failed once in WebKit and passed when rerun.

## A fix that was rejected: uncover the box once it shows

First try: show "Loading…" only while the item's page has no query box. **Rejected**, because it can lose what the user types:

- An item's query is stored in its iframe's link, after the `#`. It gets into the box only when the EDITOR's modules start up: `startEditor` → `fillFromLink` in `site/scripts/editor/editor.js`.
- Until then, an item **with** a stored query shows an **empty** box, which looks as if the query is gone.
- Text typed into that box is overwritten by the start-up, because `fillFromLink` sets the box's value whenever the link has a query.
- `keepTypedQuery` in `workspace.js` doesn't help: it only runs when an item is retried after its modules failed (`repairItem`).

The same window exists in the first 300 ms, before the cover appears, also in `0a9aebb` as it is now.

## Decisions (grilled, all accepted)

- **Q1: cover until ready.** "Loading…" covers an item from 300 ms on until its EDITOR is ready or has failed, as `0a9aebb` does. Nothing of the rejected fix is kept.
- **Q2: keep the Edit test fix.** In `workspace-ux.spec.ts`, the test waits for A's box to hide before it clicks Edit B. It passed 15 of 15 runs, 5 per browser. The change:

  ```ts
          await button(page, 'Collapse query 2').click();
  +       // Item A's query box hides once the focus has left it, after a message to the WORKSPACE and back: its card
  +       // shrinks, and a click before that, in Firefox, lands where the button was.
  +       await expect(itemBox(page, 0)).toBeHidden();
          await button(page, 'Edit query B').click();
  ```

- **Q3: a separate branch.** All of this goes on its own branch. (Out of date since: `feature/bombadil-fuzz` was merged into `main` first, in `f26b71e`, so this branch goes straight into `main`.)
- **Q4: show the query in the cover.** The text comes from the WORKSPACE's own state, `MedsyntaxUrlState.param(item.queryString, 'query')`, which the Copy button already uses for a loading item.
  - It shows as plain text (`textContent`, never HTML), not visualised and not editable.
  - The title isn't repeated: it is already in the card header.
- **Q5: also when it failed.** "This query didn't load." with Reload page, and the query under it.
- **Q6: long queries.** The cover stays the size of the iframe: 116 px for a new item, taller once sized.
  - The spinner and "Loading…" go on top, with the query below in muted text, in the query box's font.
  - What doesn't fit is cut off with a fade at the bottom, with no scrolling.
- **Q7: never an empty box for an item with a query.** Such an item gets the cover with its text **at once**.
  - The spinner and "Loading…" join it after 300 ms, so a fast load doesn't flicker a spinner.
  - A fast load switches from the plain text to the visualisation of the same query.
  - This closes the window in which typed text is overwritten.
- **Q8: empty items stay as they are.** No cover in the first 300 ms, then "Loading…" until ready. Text typed before the cover appears is kept, because `fillFromLink` only fills the box from a non-empty link.
- **Q9: rewrite `script-loading.spec.ts:312` with `page.clock`.** Hold the WORKSPACE's 300 ms timer, hold back `item.js`, type in the empty item, let `item.js` through, and check that the text stays. That is the one window in which typing in a loading item is still possible.
- **Q10: new tests in `playwright/workspace-loading.spec.ts`**, one per kind of result:
  - (a) an item with a query, whose page is held back, shows its text at once without a spinner; "Loading…" joins after 300 ms (`page.clock`);
  - (b) the text is text: a query with `<b>` in it shows `<b>`;
  - (c) "This query didn't load." shows the query;
  - (d) an empty item gets no cover in the first 300 ms;
  - (e) a long query is cut off, and the cover keeps the card's height.

  Also look at the flaky `workspace-loading.spec.ts:45`.
- **Q11: screen readers.** The query text in the cover gets `aria-hidden="true"`, because the card's buttons and the item itself carry the query once it is ready. The states are announced as now, and "This query didn't load." keeps `role="alert"`.

## Decisions while building (grilled 2026-12-13, all accepted)

- **Q13:** in the `text` state the "Loading…" row is there but invisible, so the query doesn't move when the spinner joins.
- **Q14:** the fade shows only when the query reaches the cover's bottom 1.5 em, so a short query never fades; a failed new card has little room for the query, which is accepted.
- **Q15:** with a query, the cover is aligned to the top (status centred, query left-aligned, muted, `message-box`); without one, the status is centred as before.
- **Q16:** the flaky `workspace-loading.spec.ts` "after moving it" test holds the item's page (`holdItemPage`), not `editor.js`, which WebKit may keep in memory. Checked with 20 WebKit runs each: holding `editor.js`, 4 of 20 failed; holding the page, 20 of 20 passed.
- **Q17:** tests now: `workspace-loading`, `script-loading` and `workspace-ux` in all browsers, plus the Q16 repeats; the full `npm run pw-test` before the commit.
- **Q18:** this file is committed on the branch and removed in its last commit.
- **Q20, Q21:** `CLAUDE.md` says how to serve a worktree's site (`PORT=8091 node server.js`), because the preview tool serves the main checkout.

## Open: start here

- **Q12: the base of the new branch.** Recommended: branch from **local** `main`, because `0a9aebb` is only there.

  ```bash
  git switch --no-track -c feature/loading-state-fixes main
  ```

  This deviates from CLAUDE.md, which says to branch from `origin/main`, and CLAUDE.md says to ask the user first when local `main` has commits that `origin/main` lacks. So confirm with the user. Check again how far local `main` is ahead of `origin/main`: it was 25 commits on 2026-12-13.

Then:
1. Apply the Edit test fix (Q2).
2. Build Q4 to Q8 and Q11 in `site/scripts/workspace/item-loading.js`, `workspace.js` (the cover's markup in `createItem`) and `site/workspace/style.css`.
3. Write the tests of Q9 and Q10.
4. Update `product-development/FEATURES.md` and CLAUDE.md (`item-loading.js`, `workspace-loading.spec.ts`).
5. Run the tests in all browsers.
6. Commit, and let the user merge into `main`.

## Note for finishing `feature/bombadil-fuzz` first

The two failing tests are on `main` too. So until this plan is done and merged, they will still fail in a full Playwright run on `feature/bombadil-fuzz`. That stops both `/.commit-merge` (which runs all tests in all browsers first) and `/.test-everything`.
