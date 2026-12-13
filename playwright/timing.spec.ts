// Timing tests: how long the waits the user notices take, measured by the pages themselves
// (site/scripts/infra/timing-marks.js), against the budgets of timing-budgets.ts. One scenario per wait, each in a
// normal and a heavy case (the 28-line Embase strategy of fixtures/embase-strategy.json, and in the EDITOR the whole
// Embase string of fixtures/embase-query.json).
//
// Not part of npm run pw-test: only npm run pw-timing runs it (PW_TIMING=1, its own projects in playwright.config.js),
// headless, one test at a time, so other tests don't slow it down. TIMING_CALIBRATE=1 runs each scenario 5 times,
// fails on no budget, and writes the durations to timing.json in each test's folder in test-results/.
// Bombadil's liveness properties (bombadil/liveness.ts) only catch what hangs; speed is tested here.
import fs from 'node:fs';
import {type FrameLocator} from '@playwright/test';
import {expect, test, type Page} from './base-test';
import embaseQuery from './fixtures/embase-query.json';
import embaseStrategy from './fixtures/embase-strategy.json';
import {enterQuery, itemFrame, openHeaderSection, openWorkspace, queryBox, withModule} from './helpers';
import {budgets, type Case} from './timing-budgets';

const calibrating = process.env.TIMING_CALIBRATE === '1';
const rounds = calibrating ? 5 : 1;

// --- The durations the pages recorded (timing-marks.js)

const marks = 'infra/timing-marks.js';

function durationsIn(where: Page | FrameLocator, name: string): Promise<number[]> {
    return withModule(where, marks, `({MedsyntaxTimingMarks}) => MedsyntaxTimingMarks.durations(window)
        .filter((duration) => duration.name === ${JSON.stringify(name)}).map((duration) => duration.ms)`);
}

/** Forget the durations recorded so far, so only those of the next action count. Waits that began keep running. */
function forgetDurations(where: Page | FrameLocator): Promise<void> {
    return withModule(where, marks, `({MedsyntaxTimingMarks}) => performance.getEntriesByType('mark')
        .filter((mark) => mark.name.startsWith(MedsyntaxTimingMarks.durationPrefix))
        .forEach((mark) => performance.clearMarks(mark.name))`);
}

/** Whether a wait for name has begun in this window and not ended. */
function waiting(where: Page | FrameLocator, name: string): Promise<boolean> {
    return withModule(where, marks, `({MedsyntaxTimingMarks}) => performance.getEntriesByType('mark')
        .some((mark) => mark.name.startsWith(MedsyntaxTimingMarks.startPrefix + ${JSON.stringify(name)} + ':'))`);
}

// --- Scenarios: each sets up a page, does the action and returns the durations of name it caused

type Scenario = (page: Page, kind: Case) => Promise<number[]>;

const editorQuery = {
    normal: '("heart attack" OR "myocardial infarction"[MeSH]) AND (aspirin OR clopidogrel) NOT review[pt]',
    heavy: embaseQuery.query,
};

// Workspace items: three with a reference, or the 28 lines of the strategy, each referring to earlier ones.
const workspaceItems = {
    normal: [{query: 'heart OR cardiac'}, {query: 'attack OR infarction'}, {query: '#1 AND #2'}],
    heavy: embaseStrategy.lines.map((line) => ({query: line.query})),
};
const itemCount = (kind: Case) => workspaceItems[kind].length;
const frames = (page: Page, kind: Case) => workspaceItems[kind].map((_, n) => itemFrame(page, n));

/** After an action of the WORKSPACE: wait until no item waits for name any more, and return their durations. */
async function itemDurations(page: Page, kind: Case, name: string, everyItem: boolean): Promise<number[]> {
    const all = async () => {
        const per = await Promise.all(frames(page, kind).map(async (frame) =>
            ({waiting: await waiting(frame, name), durations: await durationsIn(frame, name)})));
        return {
            waiting: per.some((item) => item.waiting),
            received: per.filter((item) => item.durations.length > 0).length,
            durations: per.flatMap((item) => item.durations),
        };
    };
    const enough = everyItem ? itemCount(kind) : 1;
    await expect.poll(async () => {
        const now = await all();
        return !now.waiting && now.received >= enough;
    }, {timeout: 30_000}).toBe(true);
    return (await all()).durations;
}

async function openItems(page: Page, kind: Case) {
    await openWorkspace(page, workspaceItems[kind]);
    // Every item has its references and look: from here on, only the action counts.
    await itemDurations(page, kind, 'references', false).catch(() => []);
    await Promise.all(frames(page, kind).map((frame) => forgetDurations(frame)));
}

const scenarios: Record<string, Scenario> = {
    async visualisation(page, kind) {
        await page.goto('/index.html');
        await forgetDurations(page);
        await enterQuery(page, editorQuery[kind]);
        await expect.poll(async () => (await durationsIn(page, 'visualisation')).length).toBeGreaterThan(0);
        return durationsIn(page, 'visualisation');
    },
    async link(page, kind) {
        // Typing: the last key after the rest of the query, and then a pause (no blur, which writes the link at once).
        await page.goto('/index.html');
        const query = editorQuery[kind];
        await queryBox(page).fill(query.slice(0, -1));
        await forgetDurations(page);
        await queryBox(page).press(query.slice(-1));
        await expect.poll(async () => (await durationsIn(page, 'link')).length).toBeGreaterThan(0);
        return durationsIn(page, 'link');
    },
    async itemReady(page, kind) {
        await openWorkspace(page, workspaceItems[kind]);
        await expect.poll(async () => (await durationsIn(page, 'itemReady')).length).toBe(itemCount(kind));
        return durationsIn(page, 'itemReady');
    },
    async itemState(page, kind) {
        await openItems(page, kind);
        // The colour mode is remembered (localStorage): the other one, so it changes in every round.
        await openHeaderSection(page);
        const colours = page.locator('#color-mode');
        await colours.selectOption(await colours.inputValue() === 'dark' ? 'light' : 'dark');
        return itemDurations(page, kind, 'itemState', true);
    },
    async references(page, kind) {
        // A new item after the first renumbers every later item, so every item with references gets new chips
        // (numbers and colours). The new item has none.
        await openItems(page, kind);
        await page.getByRole('button', {name: '+ Add query after 1', exact: true}).click();
        return itemDurations(page, kind, 'references', false);
    },
    async databaseWarnings(page, kind) {
        // Embase writes references as #1, like no database: only the warnings change.
        await openItems(page, kind);
        await page.locator('#database-choice').selectOption('embase');
        return itemDurations(page, kind, 'databaseWarnings', true);
    },
};

for (const [name, scenario] of Object.entries(scenarios)) {
    for (const kind of ['normal', 'heavy'] as Case[]) {
        test(`${name}, ${kind}`, async ({page, browserName, browser}, testInfo) => {
            test.setTimeout(rounds * 90_000);
            const perRound: number[][] = [];
            for (let round = 0; round < rounds; round++) {
                perRound.push(await scenario(page, kind));
            }
            const worst = Math.round(Math.max(...perRound.flat()));
            const {target, limit} = budgets[name];
            console.log(`${browserName} ${name} ${kind}: worst ${worst} ms (limit ${limit[kind]}, target ${target}); `
                + perRound.map((durations) => durations.map(Math.round).join(' ')).join(' | '));
            fs.writeFileSync(testInfo.outputPath('timing.json'), JSON.stringify({
                browser: browserName, version: browser.version(), name, kind, worst, perRound,
            }, null, 2));
            if (!calibrating) {
                expect(worst, `${name} (${kind}) took ${worst} ms, over its limit of ${limit[kind]} ms`)
                    .toBeLessThanOrEqual(limit[kind]);
            }
        });
    }
}
