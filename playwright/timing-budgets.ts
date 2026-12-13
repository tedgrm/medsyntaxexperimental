// The timing budgets of playwright/timing.spec.ts: how long each wait the pages measure themselves
// (site/scripts/infra/timing-marks.js) may take. Not a spec file.
//
// target: what the user should get, in ms. measured: the worst of all browsers per case (normal, heavy) in the last
// calibration (TIMING_CALIBRATE=1 npm run pw-timing, test-results/timing-<browser>.json). limit: what fails the test,
// per case: the target when measured stays within it, otherwise 1.5 times measured, rounded up. A limit above its
// target is a finding, with its reason in the comment.
// Timing differs per machine: recalibrate after a change of machine or browsers, and update `calibratedOn`.

export type Case = 'normal' | 'heavy';
export type Budget = {target: number, measured: Record<Case, number>, limit: Record<Case, number>};

export const calibratedOn = {
    date: '2026-12-13',
    machine: 'Apple M4, 16 GB, macOS 15.7.9, headless, one test at a time',
    browsers: 'Playwright 1.66.0: Chromium 160.0.8195.19, Firefox 162.0, WebKit 27.2',
};

// The first targets (itemReady 6 s, the three messages to items 500 ms) were loose: on 2026-12-13 the user set them to
// 3 s and 200 ms, between 1.25 and 4 times the worst of the first calibration.
export const budgets: Record<string, Budget> = {
    // EDITOR: a check starts, until the query is rendered.
    visualisation: {target: 100, measured: {normal: 5, heavy: 16}, limit: {normal: 100, heavy: 100}},
    // Standalone EDITOR: the last keystroke, until the link is written (the app waits 200 ms for a pause).
    link: {target: 500, measured: {normal: 203, heavy: 203}, limit: {normal: 500, heavy: 500}},
    // WORKSPACE: a card starts to load its item, until the item is ready.
    itemReady: {target: 3000, measured: {normal: 187, heavy: 1865}, limit: {normal: 3000, heavy: 3000}},
    // Item: the WORKSPACE sends itemState (here: a change of colours), until the item has applied it.
    itemState: {target: 200, measured: {normal: 49, heavy: 56}, limit: {normal: 200, heavy: 200}},
    // Item: the WORKSPACE sends references (here: a new item after the first renumbers the rest), until the chips are
    // drawn.
    references: {target: 200, measured: {normal: 52, heavy: 145}, limit: {normal: 200, heavy: 200}},
    // Item: the database changes in the WORKSPACE, until the database warnings follow.
    databaseWarnings: {target: 200, measured: {normal: 5, heavy: 52}, limit: {normal: 200, heavy: 200}},
};
