// The loading state of an item's card: while its EDITOR loads (opening, reloading, adding, duplicating, moving, a
// retry), a cover over its iframe. Its states (data-loading on the item's element):
//  - 'text'    an item with a query, at once: the query as plain text, so it never shows an empty query box, which
//              looks as if the query is gone, and in which typed text would be overwritten by the start-up
//              (fillFromLink in editor/editor.js)
//  - 'busy'    after showAfter ms: a spinner with "Loading…", above the query if it has one (so fast loads don't
//              flicker a spinner). An empty item has no cover before this: what is typed in it is kept.
//  - 'failed'  "This query didn't load.", with a button that reloads the WORKSPACE (data-part="reload", handled in
//              workspace.js), and the query under it:
//                - failLoading: the load ended without an EDITOR that works (after the retries of repairItem, or its
//                  page is gone)
//                - after failAfter ms without an EDITOR that works (a load that never ends, a dropped connection)
//  - ''        no cover. An EDITOR that is ready later after all (finishLoading) replaces the message.
//
//   startLoading(item)    its iframe starts to load; again during a load starts the waits again
//   finishLoading(item)   its EDITOR is ready
//   failLoading(item)     it didn't load
//
// The query comes from the WORKSPACE's own state (item.queryString), as text, never as HTML, and hidden from screen
// readers: the card's buttons and the item itself carry it once it is ready. A long one is cut off with a fade: the
// cover stays the size of the iframe.
//
// An item is the object of workspace.js; this module keeps its timers on it (loadingTimers). The cover is the item's
// .item-loading (createItem).
//
// It also times the load (../infra/timing-marks.js, itemReady): from the first start to the item that is ready, retries
// included.

import {MedsyntaxTimingMarks} from '../infra/timing-marks.js';
import {MedsyntaxUrlState} from '../infra/url-state.js';

const showAfter = 300;
const failAfter = 20000;

function coverOf(item) {
    return item.element.querySelector('.item-loading');
}

function clearTimers(item) {
    (item.loadingTimers || []).forEach((timer) => clearTimeout(timer));
    item.loadingTimers = [];
}

function showQuery(item) {
    const query = (MedsyntaxUrlState.param(item.queryString, 'query') || '').trim();
    const text = coverOf(item).querySelector('.item-loading-query');
    text.textContent = query;
    text.hidden = query === '';
    return query !== '';
}

function show(item, state) {
    item.element.dataset.loading = state;
    const cover = coverOf(item);
    cover.hidden = state === '';
    // Shown in 'text' too, but invisible, so the query doesn't move when the spinner joins it.
    cover.querySelector('.item-loading-busy').hidden = state !== 'busy' && state !== 'text';
    cover.querySelector('.item-loading-failed').hidden = state !== 'failed';
}

export function startLoading(item) {
    clearTimers(item);
    MedsyntaxTimingMarks.start(window, 'itemReady', item.id);
    const hasQuery = showQuery(item);
    // Already showing: it stays, so a retry doesn't make it blink.
    if (item.element.dataset.loading !== 'busy') {
        show(item, hasQuery ? 'text' : '');
        item.loadingTimers.push(setTimeout(() => show(item, 'busy'), showAfter));
    }
    item.loadingTimers.push(setTimeout(() => failLoading(item), failAfter));
}

export function finishLoading(item) {
    clearTimers(item);
    MedsyntaxTimingMarks.end(window, 'itemReady', item.id);
    show(item, '');
}

export function failLoading(item) {
    clearTimers(item);
    MedsyntaxTimingMarks.cancel(window, 'itemReady', item.id);
    showQuery(item);
    show(item, 'failed');
}
