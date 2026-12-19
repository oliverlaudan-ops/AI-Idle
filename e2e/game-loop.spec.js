import { expect, test } from '@playwright/test';

async function start(page, { throttle = false } = {}) {
    await page.clock.install();
    await page.addInitScript(({ throttle }) => {
        localStorage.setItem('ai-idle-tutorial-completed', 'true');
        if (throttle) {
            const schedule = window.setInterval.bind(window);
            let found = false;
            window.setInterval = (callback, delay, ...args) => {
                if (!found && delay === 100) {
                    found = true; // First 100 ms interval is the game simulation.
                    delay = 1000;
                }
                return schedule(callback, delay, ...args);
            };
        }
    }, { throttle });
    await page.goto('/');
    await page.locator('#btn-building-datacollector').click();
    await expect(page.locator('#building-count-datacollector')).toHaveText('1');
}

const data = page => page.evaluate(() => window.game.resources.data.amount);

test('a throttled simulation credits elapsed time and leaves inactive panels untouched', async ({ page }) => {
    await start(page, { throttle: true });
    const before = await data(page);
    await page.evaluate(() => {
        window.panelWrites = { visible: 0, hidden: 0 };
        const observer = new MutationObserver(records => records.forEach(({ target }) => {
            const panel = target.closest?.('.tab-content');
            if (panel) window.panelWrites[panel.classList.contains('active') ? 'visible' : 'hidden']++;
        }));
        observer.observe(document.querySelector('main'), { subtree: true, childList: true });
    });
    await page.clock.runFor(3200);
    expect(await data(page) - before).toBeCloseTo(3, 0);
    const writes = await page.evaluate(() => window.panelWrites);
    expect(writes.visible).toBeGreaterThan(0);
    expect(writes.hidden).toBe(0);
});

test('pause-on-blur credits offline production once on return', async ({ page }) => {
    await start(page);
    await page.evaluate(() => {
        window.game.settings.set('gameplay', 'pauseOnBlur', true);
        Object.defineProperty(document, 'hidden', { value: true, configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
    });
    const before = await data(page);
    await page.clock.runFor(6200);
    expect(await data(page)).toBe(before);
    await page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { value: false, configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.clock.runFor(300);
    expect(await data(page) - before).toBeCloseTo(6.5, 0);
});
