// The loading state of an item's card: while its EDITOR loads (opening, reloading, adding, duplicating, moving, a
// retry), a spinner with "Loading…" shows in the card, but only after a short wait, so fast loads don't flicker.
// When it doesn't load, the card says so, with a button that reloads the WORKSPACE (data-part="reload", handled in
// workspace.js):
//  - failLoading: the load ended without an EDITOR that works (after the retries of repairItem, or its page is gone)
//  - after failAfter ms without an EDITOR that works (a load that never ends, a dropped connection)
// An EDITOR that is ready later after all (finishLoading) replaces the message.
//
//   startLoading(item)    its iframe starts to load; again during a load starts the waits again
//   finishLoading(item)   its EDITOR is ready
//   failLoading(item)     it didn't load
//
// An item is the object of workspace.js; this module keeps its timers on it (loadingTimers). The status element is
// the item's .item-loading (createItem).
//
// It also times the load (../infra/timing-marks.js, itemReady): from the first start to the item that is ready, retries
// included.

import {MedsyntaxTimingMarks} from '../infra/timing-marks.js';

const showAfter = 300;
const failAfter = 20000;

function statusOf(item) {
    return item.element.querySelector('.item-loading');
}

function clearTimers(item) {
    (item.loadingTimers || []).forEach((timer) => clearTimeout(timer));
    item.loadingTimers = [];
}

function show(item, state) {
    item.element.dataset.loading = state;
    const status = statusOf(item);
    status.hidden = state === '';
    status.querySelector('.item-loading-busy').hidden = state !== 'busy';
    status.querySelector('.item-loading-failed').hidden = state !== 'failed';
}

export function startLoading(item) {
    clearTimers(item);
    MedsyntaxTimingMarks.start(window, 'itemReady', item.id);
    // Already showing: it stays, so a retry doesn't make it blink.
    if (item.element.dataset.loading !== 'busy') {
        show(item, '');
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
    show(item, 'failed');
}
