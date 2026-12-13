# Offline caching with a service worker

Requirements, agreed on 2026-12-13. **Built** (`site/sw.js`, `playwright/offline.spec.ts`). The experiment of step 1 passed: in Chromium, Firefox and WebKit the worker served the sandboxed iframes, with the server stopped and in Playwright's offline mode.

## Why

Before the worker:

An item of the WORKSPACE is an iframe that loads the EDITOR. Adding, duplicating, moving or repairing an item loads it again, and so does a reload of the page. Offline, that depends on the browser's HTTP cache, which we don't control (GitHub Pages: about 10 minutes), so a card can show "This query didn't load." Editing items that are already loaded needs no network. None of this has been tested offline yet.

## What must work

- With the connection lost: add, duplicate, move and repair items, and reload or reopen the WORKSPACE. A first visit without a network can't work.
- The WORKSPACE, its items and the EDITOR opened directly.
- No time limit of our own: after one complete visit it keeps working until the browser clears its storage.
- Online, a new deploy is what you get: nobody stays on an old version.
- No "you are offline" notice.
- Chromium, Firefox and Safari. A browser whose offline mode can't be automated is checked by hand.

## Design

- **A service worker, `site/sw.js`.** Avoiding iframe reloads instead would help with moving an item only.
- **Everything is cached at the first visit**, the help GIF included (the site is about 1.1 MB).
- **The list of files is written by hand** in `sw.js`, and a unit test fails when a file is missing from it. `deploy/version-site.js` renames its paths and stamps the version. The worker is active on a local server too, so it can be tested.
- **Versioned files come from the cache.** Pages and unversioned files come from the network, and from the cache after an error (a server error too) or 3 seconds, so a hanging connection doesn't stall an item.
- **The last 11 versions are kept**, as many as the deploy keeps online: the new one and the last 10 (about 11 MB at most): a tab that has been open for days asks for the files of its own version.
- **jQuery from code.jquery.com is cached too.** Otherwise a hanging connection makes each item wait for three CDNs in turn.
- **A new worker takes over at once**, also in open tabs and on the first visit, so a first visit is covered without a reload. Safe, because each version keeps its own files.
- **A card that didn't load doesn't retry by itself** when the connection returns: Reload page is there.
- **A way out:** a replacement `sw.js` (`tools/remove-sw.js`) that deletes the caches and unregisters itself, kept in the repo and tested.

## Build order

1. An experiment to check what isn't verified: that the worker serves the items' sandboxed iframes, and that Playwright's offline mode works with it in all three browsers. If the iframes aren't served in a browser, stop and ask before building. If only Playwright falls short, check that browser by hand.
2. The worker, the list and its unit test, `version-site.js`, and the way out.
3. `playwright/offline.spec.ts`. All other tests block service workers, so they stay as they are.
4. `FEATURES.md`, `BACKLOG.md` and `CLAUDE.md`.
