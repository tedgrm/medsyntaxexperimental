// What the timing properties of both Bombadil specs share: the durations that the pages measure themselves
// (site/scripts/infra/timing-marks.js), their budgets, and the bounds of the properties that say the view catches up.
//
// Why the pages measure: Bombadil records its states only between its actions, sometimes seconds apart (after a
// reload with many items, 7 seconds). A duration between two of its states says little; the page knows the moment
// something starts and ends.
//
// Two kinds of property use this:
//  - liveness (eventually ... within): the view catches up at all, within seconds. Catches what hangs or never
//    happens. The bounds are well above the app's own timers.
//  - budgets: every duration the page recorded stays within its limit. Catches what got slower.

import {always, eventually, extract} from '@antithesishq/bombadil';
import {MedsyntaxTimingMarks} from '../site/scripts/infra/timing-marks.js';

// --- Budgets
//
// target: what the user should get (the plan, in ms). limit: what a run may measure before it fails, set from the
// worst durations of calibration runs, with Bombadil's instrumentation of the scripts on, which makes them slower than
// for a user. A limit that had to be more than twice its target is a finding in itself.
//
// Calibration (2026-12-13, Bombadil 0.8.1, Chromium headless, 1920x1080, a MacBook): 3 runs of the EDITOR spec
// (2 min) and 5 of the WORKSPACE spec (3 min), 2 of them with database changes. measured: the worst duration of all
// runs. Every worst was below its target, so each limit is its target: the instrumentation hardly slows these down.
// Except itemReady: its limit is twice its target, because of Bombadil itself. When an iframe is removed while its
// page loads, Bombadil's interception of script requests (to instrument them) stalls for 5 to 11 seconds ("failed
// getting response body" in its log), and every item that starts to load meanwhile waits. Without Bombadil the same
// steps load in 25 to 31 ms. itemsGetReady (25 s) still catches a load that hangs.
// To calibrate again: set calibrating to true (no budget fails), run the specs with --output-path, and read the worst
// per name from worstDurations in each state of the traces (npx bombadil trace --json <trace>).
export const calibrating = false;

type Budget = {target: number, limit: number, measured: string};
export const budgets: Record<string, Budget> = {
    // EDITOR: a check starts until the query is rendered (syntaxCheck)
    visualisation: {target: 100, limit: 100, measured: '6 ms (EDITOR), 12 ms (items)'},
    // item: the WORKSPACE sends itemState until the item has applied it
    itemState: {target: 500, limit: 500, measured: '130 ms'},
    // item: the WORKSPACE sends references until the chips are drawn
    references: {target: 500, limit: 500, measured: '130 ms'},
    // item: the database changes until the database warnings follow
    databaseWarnings: {target: 500, limit: 500, measured: '9 ms'},
    // standalone EDITOR: the last change until the link is written; the app waits 200 ms (standalone-host.js)
    link: {target: 200 + 300, limit: 500, measured: '202 ms'},
    // WORKSPACE: a card starts to load until its item is ready, retries included
    itemReady: {target: 6000, limit: 12000, measured: '4966 ms, after a stall of Bombadil (see above); otherwise at most 2447 ms'},
};

// --- Durations

type Duration = {name: string, ms: number, where: string};

// Every duration the pages recorded and still keep: the page itself, and in the WORKSPACE each item. where: 'page',
// or 'item <number>' (its position in the list now). Durations of the WORKSPACE about one item (itemReady) are
// keyed by its id.
function durationsIn(state: {document: Document, window: Window}): Duration[] {
    const found: Duration[] = [];
    const itemNumbers = new Map<string, number>();
    const items = [...state.document.querySelectorAll('#item-list > li.item')];
    items.forEach((li, position) => itemNumbers.set(li.id.replace('li_item_', ''), position + 1));
    const add = (win: Window | null | undefined, where: string) => {
        try {
            for (const {name, key, ms} of MedsyntaxTimingMarks.durations(win)) {
                const item = itemNumbers.get(String(key));
                found.push({name, ms: Math.round(ms), where: where === 'page' && item ? 'item ' + item : where});
            }
        } catch (error) {
            // a window that is loading or gone
        }
    };
    add(state.window, 'page');
    items.forEach((li, position) => add(li.querySelector('iframe')?.contentWindow, 'item ' + (position + 1)));
    return found;
}

// The worst duration per name in this state, for calibration and for the violation report.
export const worstDurations = extract((state) => {
    const worst: Record<string, number> = {};
    for (const {name, ms} of durationsIn(state)) {
        worst[name] = Math.max(worst[name] ?? 0, ms);
    }
    return worst;
});

// While calibrating, a property that holds and makes Bombadil extract worstDurations in every state, so the trace
// has them (npx bombadil trace --json). Otherwise it checks nothing.
export function calibration() {
    return always(() => !calibrating || worstDurations.current !== null);
}

// The durations of a budget over its limit, as 'visualisation 142 ms > 100 ms (item 3)'.
export function overBudget(name: string) {
    return extract((state) => durationsIn(state)
        .filter((duration) => duration.name === name && duration.ms > budgets[name].limit)
        .map(({ms, where}) => `${name} ${ms} ms > ${budgets[name].limit} ms (${where})`));
}

// Every recorded duration of this name stays within its limit.
export function withinBudget(over: ReturnType<typeof overBudget>) {
    return always(() => calibrating || over.current.length === 0);
}

// In place of a budget, for the fuzz specs (editor.fuzz.ts, workspace.fuzz.ts): a property that always holds.
export function noBudget() {
    return always(() => true);
}

// --- Liveness bounds

// After Back, Forward or Reload, Bombadil can record no state for seconds while the page loads.
export const lastActionNavigates = extract((state) => ['Back', 'Forward', 'Reload'].includes(state.lastAction as string));

export const editorBound = 3;
export const workspaceBound = 5;
export const afterNavigationBound = 15;

// From every state, condition holds within the bound (seconds), or within afterNavigationBound after Back, Forward or
// Reload.
export function catchesUp(condition: () => boolean, seconds: number) {
    return always(() => eventually(condition).within(lastActionNavigates.current ? afterNavigationBound : seconds,
        'seconds'));
}

// Once right, it stays right for a second, as long as what it should show stays the same (expected, as a string):
// no late message overwrites a newer view.
export function staysRight(right: () => boolean, expected: () => string) {
    return always(() => {
        if (!right()) {
            return true;
        }
        const was = expected();
        return always(() => expected() !== was || right()).within(1, 'seconds');
    });
}
