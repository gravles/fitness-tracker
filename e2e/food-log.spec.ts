import { day, expect, test } from './support/app';
import type { Page } from '@playwright/test';

const names = (items: { name?: unknown }[]) => items.map(i => i.name);
const openEat = async (page: Page, query = '') => {
    await page.goto(`/nutrition${query}`);
    await expect(page.getByText('Whey Shake').first()).toBeVisible();
};

async function logFavorite(page: Page) {
    await page.getByRole('button', { name: /^Favorites, recent/ }).click();
    await page.getByRole('dialog').getByText('Jarlsberg Cheese').click();
    await page.getByRole('dialog').getByRole('button', { name: /^(add|log)/i }).last().click();
}

test('+ menu food shortcuts work from Eat itself, more than once', async ({ page }) => {
    await openEat(page);
    for (let i = 0; i < 2; i++) {
        await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button').click();
        await page.getByRole('dialog').getByText(/favorites/i).first().click();
        await expect(page.getByText('Jarlsberg Cheese')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.getByText('Jarlsberg Cheese')).toHaveCount(0);
    }
});

test('a failed load never wipes the day', async ({ page, backend }) => {
    let failing = true;
    backend.intercept = async ({ method, table, route }) => {
        if (failing && method === 'GET' && table === 'daily_logs') { await route.fulfill({ status: 500, headers: { 'access-control-allow-origin': '*' }, body: '{"message":"boom"}' }); return true; }
    };
    await page.goto('/nutrition');
    await expect(page.getByRole('button', { name: /try again|retry/i })).toBeVisible();
    // Logging still works from the capture bar; the save must refuse rather than start from an empty day
    await logFavorite(page);
    await expect(page.locator('[data-sonner-toast]').first()).toBeVisible();
    expect(backend.today().food_items).toHaveLength(3);
    failing = false;
    await page.getByRole('button', { name: /try again|retry/i }).first().click();
    await expect(page.getByText('Whey Shake')).toBeVisible();
    expect(names(backend.today().food_items)).toContain('Hard-Boiled Eggs');
});

test('two devices adding at once both keep their food', async ({ page, backend }) => {
    await openEat(page);
    let raced = false;
    backend.intercept = async ({ method, table }) => {
        if (method === 'PATCH' && table === 'daily_logs' && !raced) {
            raced = true; // the watch logs something between our read and our write
            const log = backend.today();
            log.food_items = [...log.food_items, { name: 'From the watch', calories: 90, protein: 1 }];
            log.updated_at = new Date().toISOString();
        }
    };
    await page.getByRole('button', { name: 'Log planned meal Chicken Power Bowl' }).click();
    await expect.poll(() => names(backend.today().food_items)).toEqual(['Whey Shake', 'Hard-Boiled Eggs', 'Everything Bagel', 'From the watch', 'Chicken Power Bowl']);
});

test('quick taps on complete and drinks are both saved', async ({ page, backend }) => {
    await openEat(page);
    await page.getByRole('switch').click();
    await page.getByRole('button', { name: 'One drink more' }).click();
    await page.getByRole('link', { name: 'Home' }).click();
    await expect.poll(() => backend.today()).toMatchObject({ nutrition_logged: true, alcohol_drinks: 1 });
});

test('the entry menu opens with a mouse; delete can be undone', async ({ page, backend }) => {
    await openEat(page);
    await page.getByRole('button', { name: /Whey Shake/ }).last().click();
    await page.getByText('Delete', { exact: true }).click();
    await expect.poll(() => backend.today().food_items.length).toBe(2);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect.poll(() => backend.today().food_items.length).toBe(3);
});

test('portion can be typed; totals follow', async ({ page, backend }) => {
    await openEat(page);
    await page.getByText('Whey Shake').click();
    const quantity = page.getByRole('spinbutton', { name: /quantity/i });
    await quantity.fill('0.5');
    await expect(quantity).toHaveValue('0.5');
    await page.getByRole('button', { name: /^save/i }).click();
    await expect.poll(() => backend.today().food_items.find(f => f.name === 'Whey Shake')?.quantity).toBe(0.5);
    expect(backend.today().calories).toBe(498);
});

test('food logged offline appears at once and syncs later', async ({ page, context, backend }) => {
    await openEat(page);
    await context.setOffline(true);
    backend.intercept = async ({ route }) => { await route.abort('internetdisconnected'); return true; };
    await page.getByRole('button', { name: /Whey Shake/ }).last().click();
    await page.getByText('Duplicate', { exact: true }).click();
    await expect(page.getByText(/offline/i).first()).toBeVisible();
    await expect(page.getByText('Whey Shake')).toHaveCount(2);
    expect(backend.today().food_items).toHaveLength(3);
    backend.intercept = null;
    await context.setOffline(false);
    await expect.poll(() => backend.today().food_items.length, { timeout: 15000 }).toBe(4);
});

test('re-logging a recent food stamps it now, with its own id', async ({ page, backend }) => {
    await openEat(page, '?action=favorites');
    await page.getByRole('dialog').getByText(/recent/i).first().click();
    await page.getByRole('dialog').getByText('Everything Bagel').first().click();
    await page.getByRole('dialog').getByRole('button', { name: /^(add|log)/i }).last().click();
    await expect.poll(() => backend.today().food_items.length).toBe(4);
    const added = backend.today().food_items[3];
    expect(Math.abs(Date.now() - Date.parse(added.logged_at as string))).toBeLessThan(60_000);
    expect(new Set(backend.today().food_items.map(f => f.id)).size).toBe(4);
});

test('a check-in saves only what was answered', async ({ page, backend }) => {
    const today = backend.today();
    today.sleep_quality = null;
    today.energy_level = null;
    await page.goto('/');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: /4/ }).first().click();
    await dialog.getByRole('button', { name: /^(save|log|done|submit|check in)/i }).click();
    await expect.poll(() => backend.today().sleep_quality).toBe(4);
    expect(backend.today().energy_level).toBeNull();
    expect(backend.today().date).toBe(day(0));
});

test('swiping an entry right duplicates it, without opening the editor', async ({ page, backend, browserName }) => {
    test.skip(browserName !== 'chromium', 'real touch input needs the Chrome protocol');
    await openEat(page);
    const box = (await page.getByText('Whey Shake').boundingBox())!;
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0) =>
        cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: box.x + x, y: box.y + 5 }] });
    await touch('touchStart', 5);
    for (let x = 15; x <= 125; x += 10) await touch('touchMove', x);
    await touch('touchEnd');
    await expect.poll(() => backend.today().food_items.length).toBe(4);
    await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('a usual is one tap, lands on now, and can be undone', async ({ page, backend }) => {
    backend.today().food_items = [];
    backend.today().calories = 0;
    await page.goto('/nutrition');
    await page.getByRole('button', { name: 'Log Whey Shake' }).click();
    await expect.poll(() => backend.today().food_items.map(f => f.name)).toEqual(['Whey Shake']);
    expect(Date.now() - Date.parse(backend.today().food_items[0].logged_at as string)).toBeLessThan(60_000);
    await expect(page.getByRole('button', { name: 'Log Whey Shake' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect.poll(() => backend.today().food_items.length).toBe(0);
});

test('typed food is checked before it is logged', async ({ page, backend }) => {
    await page.route('**/api/ai/**', route => route.fulfill({ json: {
        intent: 'log_food', original: 'two eggs and a beer',
        data: { items: [{ name: 'Eggs', calories: 140, protein: 12, carbs: 1, fat: 10 }, { name: 'Beer', calories: 150, protein: 1, carbs: 12, fat: 0, alcohol_units: 1 }] },
    } }));
    await openEat(page);
    await page.getByRole('button', { name: 'Type what you ate' }).click();
    await page.getByRole('dialog').getByRole('textbox').fill('two eggs and a beer');
    await page.getByRole('dialog').getByRole('button').last().click();
    const review = page.getByRole('dialog', { name: 'Does this look right?' });
    await expect(review).toBeVisible();
    expect(backend.today().food_items).toHaveLength(3);
    // The sheet covers the nav, and Escape closes only the editor stacked on top of it
    const box = (await review.boundingBox())!;
    expect(Math.round(box.y + box.height)).toBe(page.viewportSize()!.height);
    await review.getByRole('button', { name: 'Edit Eggs' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(2);
    await page.keyboard.press('Escape');
    await expect(review).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await review.getByRole('group', { name: 'Eggs portions' }).getByRole('button', { name: 'Half a portion more' }).click();
    await review.getByRole('button', { name: 'Log 2 items · 360 kcal' }).click();
    await expect.poll(() => backend.today().food_items.slice(3).map(f => [f.name, f.quantity])).toEqual([['Eggs', 1.5], ['Beer', undefined]]);
    await expect.poll(() => backend.today().alcohol_drinks).toBe(1);
});
