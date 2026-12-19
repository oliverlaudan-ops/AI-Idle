import { expect, test } from '@playwright/test';

const collector = '#btn-building-datacollector';
const count = '#building-count-datacollector';

async function startGame(page) {
    await page.goto('/');
    await page.locator('#tutorial-tooltip').getByRole('button', { name: 'Skip' }).click();
    await expect(page.locator('#tutorial-tooltip')).toBeHidden();
}

test('buy a Data Collector, produce Data and restore progress', async ({ page }) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await startGame(page);

    await expect(page.locator(count)).toHaveText('0');
    await page.locator(collector).click();
    await expect(page.locator(count)).toHaveText('1');
    await expect(page.locator('#data-rate')).toHaveText('(+1/s)');
    await expect.poll(async () => Number(await page.locator('#data-amount').textContent())).toBeGreaterThan(0);

    await page.locator('#btn-save').click();
    await expect(page.locator('#last-save-time')).not.toHaveText('Never');
    await page.reload();
    await expect(page.locator(count)).toHaveText('1');
    await expect(page.locator('#data-rate')).toHaveText('(+1/s)');
    expect(errors).toEqual([]);
});

test('TensorFlow CDN failure does not stop the base game', async ({ page }) => {
    let requests = 0;
    await page.route('https://cdn.jsdelivr.net/npm/@tensorflow/**', route => {
        requests++;
        return route.abort('failed');
    });
    await startGame(page);
    expect(requests).toBe(0);
    page.once('dialog', dialog => dialog.accept());
    await page.getByRole('tab', { name: /AI Lab/ }).click();
    await expect(page.getByRole('heading', { name: /Failed to load RL Bot/ })).toBeVisible();
    expect(requests).toBe(1);

    await page.getByRole('tab', { name: /Infrastructure/ }).click();
    await page.locator(collector).click();
    await expect(page.locator(count)).toHaveText('1');
    await expect(page.locator('#data-rate')).toHaveText('(+1/s)');
});
