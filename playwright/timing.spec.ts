// Timing tests: how long the waits the user notices take, measured by the pages themselves
// (site/scripts/infra/timing-marks.js), against the budgets of timing-budgets.ts. One scenario per wait, each in a
// normal and a heavy case (the 28-line Embase strategy of fixtures/embase-strategy.json, and in the EDITOR the whole
// Embase string of fixtures/embase-query.json).
//
// Not part of npm run pw-test: only npm run pw-timing runs it (PW_TIMING=1, its own projects in playwright.config.js),
// headless, one test at a time, so other tests don't slow it down. TIMING_CALIBRATE=1 runs each scenario 5 times,
// fails on no budget, and writes every duration to test-results/timing-<browser>.json.
// Bombadil's liveness properties (bombadil/liveness.ts) only catch what hangs; speed is tested here.
import fs from 'node:fs';
import path from 'node:path';
import {type FrameLocator} from '@playwright/test';
import {expect, test, type Page} from './base-test';
import embaseQuery from './fixtures/embase-query.json';
import embaseStrategy from './fixtures/embase-strategy.json';
import {enterQuery, itemFrame, openHeaderSection, openWorkspace, queryBox, withModule, workspaceItems} from './helpers';
import {budgets, type Case} from './timing-budgets';

const calibrating = process.env.TIMING_CALIBRATE === '1';
const rounds = calibrating ? 5 : 1;

// --- The durations the pages recorded (timing-marks.js), in the page's own module

const marks = 'infra/timing-marks.js';
const callMarks = (where: Page | FrameLocator, call: string) =>
    withModule(where, marks, `({MedsyntaxTimingMarks}) => MedsyntaxTimingMarks.${call}`);

const durationsIn = async (where: Page | FrameLocator, name: string): Promise<number[]> =>
    (await callMarks(where, 'durations(window)'))
        .filter((duration: {name: string}) => duration.name === name).map((duration: {ms: number}) => duration.ms);
/** Only the durations of what comes next count; waits that began keep running. */
const forgetDurations = (where: Page | FrameLocator): Promise<void> => callMarks(where, 'forgetDurations(window)');
const isWaiting = (where: Page | FrameLocator, name: string): Promise<boolean> =>
    callMarks(where, `isWaiting(window, ${JSON.stringify(name)})`);

// --- Scenarios: each sets up a page, does the action and returns the durations of name it caused

type Scenario = (page: Page, kind: Case) => Promise<number[]>;

const editorQuery = {
    normal: '("heart attack" OR "myocardial infarction"[MeSH]) AND (aspirin OR clopidogrel) NOT review[pt]',
    heavy: embaseQuery.query,
};

// Workspace items: three, the last with references, or the 28 lines of the strategy, 13 of them referring to
// earlier ones.
const itemQueries = {
    normal: [{query: 'heart OR cardiac'}, {query: 'attack OR infarction'}, {query: '#1 AND #2'}],
    heavy: embaseStrategy.lines.map((line) => ({query: line.query})),
};
const itemCount = (kind: Case) => itemQueries[kind].length;
const itemsWithReferences = (kind: Case) => itemQueries[kind].filter(({query}) => /#[0-9]/.test(query)).length;

/**
 * After an action of the WORKSPACE: wait until at least `receivers` items (all on the page, in their order now) have
 * recorded a duration of name and none still waits for one, and return those durations.
 */
async function itemDurations(page: Page, name: string, receivers: number): Promise<number[]> {
    const readItems = async () => {
        const frames = Array.from({length: await workspaceItems(page).count()}, (_, n) => itemFrame(page, n));
        return Promise.all(frames.map(async (frame) =>
            ({waiting: await isWaiting(frame, name), durations: await durationsIn(frame, name)})));
    };
    await expect.poll(async () => {
        const items = await readItems();
        return !items.some((item) => item.waiting)
            && items.filter((item) => item.durations.length > 0).length >= receivers;
    }, {timeout: 30_000}).toBe(true);
    return (await readItems()).flatMap((item) => item.durations);
}

/** Open the WORKSPACE with the items of kind, and wait until every item with references has its chips. */
async function openItems(page: Page, kind: Case) {
    await openWorkspace(page, itemQueries[kind]);
    await itemDurations(page, 'references', itemsWithReferences(kind));
    await Promise.all(Array.from({length: itemCount(kind)}, (_, n) => forgetDurations(itemFrame(page, n))));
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
        await openWorkspace(page, itemQueries[kind]);
        await expect.poll(async () => (await durationsIn(page, 'itemReady')).length).toBe(itemCount(kind));
        return durationsIn(page, 'itemReady');
    },
    async itemState(page, kind) {
        await openItems(page, kind);
        // The colour mode is remembered (localStorage): the other one, so it changes in every round.
        await openHeaderSection(page);
        const colours = page.locator('#color-mode');
        await colours.selectOption(await colours.inputValue() === 'dark' ? 'light' : 'dark');
        return itemDurations(page, 'itemState', itemCount(kind));
    },
    async references(page, kind) {
        // A new item after the first renumbers every later item, so every item with references gets new chips
        // (numbers and colours). The new item has none, and the others move one down.
        await openItems(page, kind);
        await page.getByRole('button', {name: '+ Add query after 1', exact: true}).click();
        return itemDurations(page, 'references', itemsWithReferences(kind));
    },
    async databaseWarnings(page, kind) {
        // Embase writes references as #1, like no database: only the warnings change.
        await openItems(page, kind);
        await page.locator('#database-choice').selectOption('embase');
        return itemDurations(page, 'databaseWarnings', itemCount(kind));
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
            // One file per browser (one test at a time, so no other writes it now)
            const file = path.join(testInfo.project.outputDir, `timing-${browserName}.json`);
            const recorded = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [];
            recorded.push({browser: browserName, version: browser.version(), name, kind, worst, perRound});
            fs.writeFileSync(file, JSON.stringify(recorded, null, 2));
            if (!calibrating) {
                expect(worst, `${name} (${kind}) took ${worst} ms, over its limit of ${limit[kind]} ms`)
                    .toBeLessThanOrEqual(limit[kind]);
            }
        });
    }
}
