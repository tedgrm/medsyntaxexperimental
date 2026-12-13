// @ts-check
import {test, expect, type Page} from './base-test';
import {emptyItemInput, openWorkspace, waitForItems, workspaceItem} from './helpers';

// The loading state of an item's card (site/scripts/workspace/item-loading.js): "Loading…" with a spinner once a
// load takes longer than 300 ms, and "This query didn't load." with a reload button when it doesn't load (after the
// retries, after 20 seconds, or when its page is gone).

const loading = (page: Page, n: number) => workspaceItem(page, n).getByText('Loading…');
const failed = (page: Page, n: number) => workspaceItem(page, n).getByText("This query didn't load.");
const reloadButton = (page: Page, n: number) =>
    workspaceItem(page, n).getByRole('button', {name: 'Reload page', exact: true});

// Holds every request for the EDITOR's editor.js until release() is called.
async function holdEditorScript(page: Page) {
    let release = () => {};
    const held = new Promise<void>((resolve) => { release = resolve; });
    await page.route('**/scripts/editor/editor.js', async (route) => {
        await held;
        await route.continue();
    });
    return release;
}

test.describe('WORKSPACE item loading', () => {
    test('shows nothing for a load that is fast', async ({page}) => {
        await page.goto('/workspace/');
        await waitForItems(page, 1);
        await expect(workspaceItem(page, 0).locator('.item-loading')).toBeHidden();
    });

    test('shows Loading… while a load takes long, and then the item', async ({page}) => {
        const release = await holdEditorScript(page);
        await page.goto('/workspace/', {waitUntil: 'domcontentloaded'});
        await expect(loading(page, 0)).toBeVisible();
        // The card keeps its height: the iframe is under it.
        const box = await workspaceItem(page, 0).locator('.item-editor').boundingBox();
        expect(box!.height).toBeGreaterThan(100);
        release();
        await waitForItems(page, 1);
        await expect(loading(page, 0)).toBeHidden();
        await expect(failed(page, 0)).toBeHidden();
    });

    test('shows Loading… when an item loads again, here after moving it', async ({page}) => {
        await openWorkspace(page, [{query: 'heart'}, {query: 'lung'}]);
        const release = await holdEditorScript(page);
        await workspaceItem(page, 0).getByRole('button', {name: 'Move down query 1', exact: true}).click();
        await expect(loading(page, 1)).toBeVisible();
        await expect(loading(page, 0)).toBeHidden();
        release();
        await waitForItems(page, 2);
        await expect(loading(page, 1)).toBeHidden();
    });

    test('says it did not load after the retries, and reloads the WORKSPACE', async ({page}) => {
        await page.route('**/scripts/editor/editor.js', (route) => route.abort());
        await page.goto('/workspace/');
        await expect(failed(page, 0)).toBeVisible();
        await expect(loading(page, 0)).toBeHidden();
        await page.unroute('**/scripts/editor/editor.js');
        await reloadButton(page, 0).click();
        await waitForItems(page, 1);
        await expect(failed(page, 0)).toBeHidden();
        await expect(emptyItemInput(page, 0)).toBeVisible();
    });

    test('says it did not load after 20 seconds, until it does', async ({page}) => {
        await page.clock.install();
        const release = await holdEditorScript(page);
        await page.goto('/workspace/', {waitUntil: 'domcontentloaded'});
        await expect(loading(page, 0)).toBeVisible();
        await page.clock.fastForward(20000);
        await expect(failed(page, 0)).toBeVisible();
        await expect(loading(page, 0)).toBeHidden();
        release();
        await waitForItems(page, 1);
        await expect(failed(page, 0)).toBeHidden();
        await expect(emptyItemInput(page, 0)).toBeVisible();
    });

    test('says it did not load when its page is gone, besides the notice at the top', async ({page}) => {
        await page.route(/\/index\.html\?ws=/, (route) => route.fulfill({status: 404, body: 'Not found'}));
        await page.goto('/workspace/');
        await expect(failed(page, 0)).toBeVisible();
        await expect(page.locator('#reload-notice')).toBeVisible();
    });

    test('the spinner stands still with reduced motion', async ({page}) => {
        await page.emulateMedia({reducedMotion: 'reduce'});
        const release = await holdEditorScript(page);
        await page.goto('/workspace/', {waitUntil: 'domcontentloaded'});
        await expect(loading(page, 0)).toBeVisible();
        const spinner = workspaceItem(page, 0).locator('.spinner');
        expect(await spinner.evaluate((element) => getComputedStyle(element).animationName)).toBe('none');
        release();
    });
});
