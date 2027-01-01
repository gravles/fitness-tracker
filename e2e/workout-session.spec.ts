import { day, expect, test } from './support/app';
import type { Page } from '@playwright/test';

const log = (page: Page) => page.getByRole('button', { name: /^(Log|Update) set/ });

async function startToday(page: Page) {
    await page.goto('/');
    await page.getByRole('button', { name: 'Start Quick 25 A' }).click();
    await expect(page.getByRole('heading', { name: 'Row warm-up' })).toBeVisible();
}

async function finish(page: Page) {
    await page.getByRole('button', { name: 'Finish', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Finish workout' }).click();
}

test('saves what the button says: last weight, range targets, supersets', async ({ page, backend }) => {
    await startToday(page);
    await expect(page.getByRole('navigation', { name: 'Main navigation' })).toHaveCount(0);
    await expect(log(page)).toHaveText('Log set 1: 3 min');
    await log(page).click();
    await expect(page.getByRole('timer')).toContainText('Rest');

    await expect(page.getByRole('heading', { name: 'Goblet Squat' })).toBeVisible();
    await expect(page.getByText('Superset with DB Bench Press')).toBeVisible();
    await expect(page.getByText(/Start at 35-40 lb/)).toBeVisible();
    await expect(log(page)).toHaveText('Log set 1: 40 lb × 10');
    await log(page).click();
    // Straight to the other half of the superset, no rest
    await expect(page.getByRole('heading', { name: 'DB Bench Press' })).toBeVisible();
    await expect(page.getByRole('timer')).toHaveCount(0);
    await expect(log(page)).toHaveText('Log set 1: 45 lb × 11');
    await page.getByRole('button', { name: 'Weight, lb: 2.5 more' }).click();
    await log(page).click();
    await expect(page.getByRole('heading', { name: 'Goblet Squat' })).toBeVisible();

    await finish(page);
    await expect(page.getByText('Workout saved')).toBeVisible();
    await expect(page.getByText('Up 2.5 lb on last time')).toBeVisible();
    const saved = backend.savedToday();
    expect(saved).toHaveLength(1);
    expect(saved[0].sets).toEqual(['Row warm-up: 0x3', 'Goblet Squat: 40x10', 'DB Bench Press: 47.5x11']);
    expect(backend.db.scheduled_workouts[0]).toMatchObject({ status: 'completed', completed_workout_id: saved[0].id });
    expect(backend.today()).toMatchObject({ movement_completed: true });
    expect(backend.today().food_items).toHaveLength(3);
});

test('a double tap does not create a second workout', async ({ page, backend }) => {
    await startToday(page);
    await log(page).dblclick();
    await expect.poll(() => backend.savedToday().length).toBe(1);
});

test('leaving, refreshing and coming back resumes the same workout', async ({ page, backend }) => {
    await startToday(page);
    await log(page).click();
    await expect.poll(() => backend.savedToday().length).toBe(1);
    await page.getByRole('button', { name: /Minimize/ }).click();
    await expect(page.getByText('Workout in progress')).toBeVisible();
    await page.reload();
    await page.getByRole('button', { name: 'Resume Quick 25 A' }).click();
    await page.waitForURL('**/workout/active/new');
    await expect(log(page)).toBeVisible();
    await page.reload();
    await expect(page.getByText('1 of 6 sets')).toBeVisible();
    await log(page).click();
    await finish(page);
    await expect(page.getByText('Workout saved')).toBeVisible();
    expect(backend.savedToday()).toHaveLength(1);
});

test('clock and rest keep time while the phone sleeps', async ({ page, backend }) => {
    await page.clock.install({ time: new Date(`${day(0)}T11:15:00`) });
    await startToday(page);
    await log(page).click();
    await page.clock.fastForward('20:00');
    await expect(page.getByLabel('Elapsed time')).toHaveText(/^20:/);
    await expect(page.getByRole('timer')).toHaveCount(0);
    await finish(page);
    await expect(page.getByText('Workout saved')).toBeVisible();
    expect(backend.savedToday()[0].duration).toBe(20);
});

test('finishing offline keeps the workout and syncs it later', async ({ page, context, backend }) => {
    await startToday(page);
    await log(page).click();
    await expect(log(page)).toHaveText('Log set 1: 40 lb × 10');
    await expect.poll(() => backend.savedToday().length).toBe(1);
    await context.setOffline(true);
    backend.intercept = async ({ route }) => { await route.abort('internetdisconnected'); return true; };
    await log(page).click();
    await expect(page.getByText('on phone')).toBeVisible();
    await finish(page);
    await expect(page.getByText(/Saved on this phone/)).toBeVisible();
    expect(backend.savedToday()[0].sets).toEqual(['Row warm-up: 0x3']);

    backend.intercept = null;
    await context.setOffline(false);
    await expect.poll(() => backend.savedToday()[0]?.sets, { timeout: 15000 }).toEqual(['Row warm-up: 0x3', 'Goblet Squat: 40x10']);
    await expect.poll(() => backend.db.scheduled_workouts[0].status).toBe('completed');
});

test('correcting an old workout keeps its day, length and the running session', async ({ page, backend }) => {
    const old = backend.db.workouts[0];
    await page.goto(`/workout/active/${old.id}`);
    await page.getByRole('button', { name: /Set 1, done/ }).click();
    await page.getByRole('button', { name: 'Reps: 1 more' }).click();
    await log(page).click();
    await page.getByRole('button', { name: 'Finish', exact: true }).click();
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Workout updated')).toBeVisible();
    await expect(page).toHaveURL(/\/schedule/);
    expect(old).toMatchObject({ date: day(-9), duration: 27 });
    expect(backend.db.workout_sets.filter(s => s.reps === 13)).toHaveLength(1);
    expect(backend.db.workout_sets).toHaveLength(4);
    expect(backend.today().movement_completed).toBeNull();
});

test('offers the short version and asks before replacing a running workout', async ({ page, backend }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /short version/ }).click();
    await expect(page.getByRole('heading', { name: 'Push-ups' })).toBeVisible();
    await log(page).click();
    await expect.poll(() => backend.savedToday().length).toBe(1);
    await page.goto('/workout/active/new?template=other');
    await expect(page.getByText('You have a workout in progress')).toBeVisible();
    await page.getByRole('button', { name: 'Resume Quick 25 A' }).click();
    await expect(page.getByText('1 of 2 sets')).toBeVisible();
});

test('discarding removes what was autosaved', async ({ page, backend }) => {
    await startToday(page);
    await log(page).click();
    await expect.poll(() => backend.savedToday().length).toBe(1);
    await page.getByRole('button', { name: 'Finish', exact: true }).click();
    await page.getByRole('button', { name: 'Discard workout' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Discard workout' }).click();
    await expect.poll(() => backend.savedToday().length).toBe(0);
});
