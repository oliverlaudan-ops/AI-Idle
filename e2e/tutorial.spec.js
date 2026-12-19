import { expect, test } from '@playwright/test';

for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    test(`new player can finish the tutorial at ${viewport.width}px`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await page.goto('/');
        const tutorial = page.locator('#tutorial-tooltip');
        const next = tutorial.getByRole('button', { name: 'Next', exact: true });

        await expect(tutorial).toContainText('Welcome to AI Idle!');
        await next.click();
        await expect(tutorial).toContainText('Your Resources');
        await expect(page.locator('#tutorial-spotlight')).toBeVisible({ timeout: 3500 });
        await next.click();

        await expect(tutorial).toContainText('Build a Data Collector');
        await page.locator('#btn-building-datacollector').click();
        await expect(page.locator('#building-count-datacollector')).toHaveText('1');
        await expect(tutorial).toContainText('Train Your First Model');
        await expect(page.locator('#tab-training')).toBeVisible({ timeout: 3500 });
        await expect(page.locator('#btn-model-digitrecognition')).toBeDisabled();
        await next.click();
        await expect(tutorial).toContainText('Research Points');
        await next.click();

        await expect(tutorial).toContainText('Research Tree');
        await page.getByRole('tab', { name: /Research/ }).click();
        await expect(tutorial).toContainText('Deployment');
        await next.click();
        await tutorial.getByRole('button', { name: 'Finish' }).click();
        await expect(tutorial).toBeHidden();

        await page.reload();
        await expect(page.locator('#btn-building-datacollector')).toBeVisible();
        await expect(tutorial).toBeHidden();
    });
}
