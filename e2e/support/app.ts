import { test as base, expect, type Page, type Route } from '@playwright/test';
import { randomUUID } from 'node:crypto';

/**
 * Runs the real UI against an in-memory stand-in for Supabase, so a test can
 * check what was actually saved. The dev server for e2e is started with a fake
 * Supabase address (playwright.config.ts): no test can reach real data.
 */
export const USER_ID = 'd0000000-0000-4000-8000-000000000001';
const SUPABASE = 'http://127.0.0.1:54999';

type Row = Record<string, unknown>;
export type Tables = Record<string, Row[]>;

const pad = (n: number) => String(n).padStart(2, '0');
/** yyyy-mm-dd, `offset` days from today, local time */
export function day(offset = 0): string {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function at(offset: number, hour: number, minute = 0): string {
    return new Date(`${day(offset)}T${pad(hour)}:${pad(minute)}:00`).toISOString();
}
export const food = (name: string, calories: number, protein: number, extra: Row = {}): Row => ({
    id: randomUUID(), name, calories, protein, carbs: 10, fat: 5, quantity: 1, ...extra,
});

const QUICK_25: Row[] = [
    { name: 'Row warm-up', sets: 1, reps: '3 min', rest_seconds: 30, notes: 'Easy pace.', order: 1 },
    { name: 'Goblet Squat', sets: 2, reps: '10', rest_seconds: 45, notes: 'Start at 35-40 lb. Pair with DB Bench: squat, bench, rest.', order: 2 },
    { name: 'DB Bench Press', sets: 2, reps: '8-12', rest_seconds: 60, notes: 'Leave 2 reps in the tank.', order: 3 },
    { name: 'Plank', sets: 1, reps: '30', rest_seconds: 30, notes: 'Seconds, not reps.', order: 4 },
];

export function seed(): Tables {
    const past = randomUUID();
    const squat = randomUUID();
    const bench = randomUUID();
    const usual = [food('Whey Shake', 250, 48), food('Hard-Boiled Eggs', 143, 12), food('Everything Bagel', 230, 18)];
    const logDay = (offset: number): Row => ({
        id: randomUUID(), user_id: USER_ID, date: day(offset), nutrition_logged: false, movement_completed: null,
        calories: 623, protein_grams: 78, carbs_grams: 30, fat_grams: 15, alcohol_drinks: 0, sleep_quality: 4, energy_level: 4,
        food_items: usual.map((f, i) => ({ ...f, id: randomUUID(), logged_at: at(offset, 0, 10 + i), source: 'manual' })),
        updated_at: at(offset, 0, 30),
    });
    return {
        daily_logs: [logDay(-2), logDay(-1), logDay(0)],
        user_settings: [{ user_id: USER_ID, display_name: 'Sam', target_protein: 180, target_calories: 2300, target_weight: 200, current_level: 5, total_xp: 460, custom_habits: [], streak_type: 'any' }],
        body_metrics: [{ id: randomUUID(), user_id: USER_ID, date: day(-1), weight: 212, measurements: {} }],
        workout_templates: [{ id: 'tpl-1', author_id: USER_ID, name: 'Quick 25 A', exercises: QUICK_25, fallback_exercises: [{ name: 'Push-ups', sets: 2, reps: '10', rest_seconds: 45, order: 1 }] }],
        scheduled_workouts: [{ id: 'sched-1', user_id: USER_ID, template_id: 'tpl-1', scheduled_date: day(0), scheduled_time: '11:15:00', title: 'Quick 25 A', status: 'scheduled', notes: null, duration_minutes: 30, use_fallback: false }],
        workouts: [{ id: past, user_id: USER_ID, date: day(-9), activity_type: 'Quick 25 A', duration: 27, intensity: 'Moderate', source: 'manual', created_at: at(-9, 11) }],
        workout_exercises: [
            { id: squat, workout_id: past, exercise_name: 'Goblet Squat', order_index: 0 },
            { id: bench, workout_id: past, exercise_name: 'DB Bench Press', order_index: 1 },
        ],
        workout_sets: [1, 2].flatMap(n => [
            { id: randomUUID(), exercise_id: squat, set_number: n, weight: 40, reps: 12, completed: true },
            { id: randomUUID(), exercise_id: bench, set_number: n, weight: 45, reps: 11, completed: true },
        ]),
        favorite_foods: [{ ...food('Jarlsberg Cheese', 70, 5), user_id: USER_ID }],
        planned_meals: [{ id: 'pm-1', user_id: USER_ID, name: 'Chicken Power Bowl', calories: 610, protein: 52, carbs: 48, fat: 20, scheduled_date: day(0), slot: 'lunch', scheduled_time: '13:00:00', status: 'planned' }],
    };
}

const NOT_FILTERS = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns', 'or', 'and']);
function matches(row: Row, params: [string, string][]): boolean {
    return params.every(([key, raw]) => {
        if (NOT_FILTERS.has(key)) return true;
        const negate = raw.startsWith('not.');
        const spec = negate ? raw.slice(4) : raw;
        const dot = spec.indexOf('.');
        const [op, value] = [spec.slice(0, dot), spec.slice(dot + 1)];
        const actual = row[key];
        const list = () => value.slice(1, -1).split(',').map(v => v.replace(/"/g, ''));
        const ok = op === 'eq' ? String(actual) === value
            : op === 'neq' ? String(actual) !== value
            : op === 'gte' ? String(actual) >= value
            : op === 'lte' ? String(actual) <= value
            : op === 'is' ? (value === 'null' ? actual == null : String(actual) === value)
            : op === 'in' ? list().includes(String(actual))
            : true;
        return negate ? !ok : ok;
    });
}

export interface FakeBackend {
    db: Tables;
    /** Return true after handling the route yourself to simulate slowness or failure */
    intercept: ((req: { method: string; table: string; url: URL; route: Route }) => Promise<boolean | void>) | null;
    today: () => Row & { food_items: Row[] };
    /** Workouts saved today, as "Exercise: 40x10, 40x10" */
    savedToday: () => { id: string; title: string; date: string; duration: number; notes: string; sets: string[] }[];
}

async function install(page: Page): Promise<FakeBackend> {
    const backend: FakeBackend = {
        db: seed(),
        intercept: null,
        today: () => backend.db.daily_logs.find(l => l.date === day(0)) as Row & { food_items: Row[] },
        savedToday: () => backend.db.workouts.filter(w => w.date === day(0)).map(w => ({
            id: w.id as string, title: w.activity_type as string, date: w.date as string, duration: w.duration as number, notes: w.notes as string,
            sets: backend.db.workout_exercises.filter(e => e.workout_id === w.id)
                .sort((a, b) => (a.order_index as number) - (b.order_index as number))
                .map(e => `${e.exercise_name}: ${backend.db.workout_sets.filter(s => s.exercise_id === e.id).sort((a, b) => (a.set_number as number) - (b.set_number as number)).map(s => `${s.weight}x${s.reps}`).join(', ')}`),
        })),
    };
    const embed = (table: string, row: Row): Row => {
        const { db } = backend;
        if (table === 'scheduled_workouts') return { ...row, template: db.workout_templates.find(t => t.id === row.template_id) ?? null };
        if (table === 'workouts') return { ...row, exercises: db.workout_exercises.filter(e => e.workout_id === row.id).map(e => embed('workout_exercises', e)) };
        if (table === 'workout_exercises') return { ...row, sets: db.workout_sets.filter(s => s.exercise_id === row.id) };
        return row;
    };
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };

    await page.route(`${SUPABASE}/**`, async route => {
        const request = route.request();
        const method = request.method();
        const url = new URL(request.url());
        const send = (status: number, body: unknown) => route.fulfill({ status, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(body) });
        if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
        if (url.pathname.startsWith('/auth/')) return send(200, { id: USER_ID, email: 'test@example.com', user_metadata: {} });
        const table = url.pathname.replace('/rest/v1/', '');
        if (await backend.intercept?.({ method, table, url, route })) return;
        if (table.startsWith('rpc/')) return send(404, { code: 'PGRST202', message: 'not found' });

        const rows = (backend.db[table] ??= []);
        const params = [...url.searchParams];
        const headers = request.headers();
        const single = (headers.accept ?? '').includes('pgrst.object');
        const reply = (list: Row[]) => !single ? send(200, list)
            : list.length === 1 ? send(200, list[0])
            : send(406, { code: 'PGRST116', message: 'not a single row', details: '', hint: null });

        if (method === 'GET' || method === 'HEAD') {
            let found = rows.filter(r => matches(r, params));
            for (const order of (url.searchParams.get('order') ?? '').split(',').filter(Boolean).reverse()) {
                const [key, direction] = order.split('.');
                found = [...found].sort((a, b) => String(a[key]).localeCompare(String(b[key])) * (direction === 'desc' ? -1 : 1));
            }
            const limit = Number(url.searchParams.get('limit'));
            return reply((limit ? found.slice(0, limit) : found).map(r => embed(table, r)));
        }
        const body = request.postDataJSON() as Row | Row[] | null;
        if (method === 'POST') {
            const upsert = (headers.prefer ?? '').includes('merge-duplicates');
            const keys = (url.searchParams.get('on_conflict') ?? 'id').split(',');
            const result: Row[] = [];
            for (const input of [body].flat() as Row[]) {
                const clash = rows.find(r => keys.every(k => input[k] !== undefined && r[k] === input[k]))
                    ?? (table === 'daily_logs' ? rows.find(r => r.date === input.date && r.user_id === input.user_id) : undefined);
                if (clash && !upsert) return send(409, { code: '23505', message: 'duplicate key' });
                if (clash) result.push(Object.assign(clash, input));
                else {
                    // daily_logs.nutrition_logged really does default to true in production
                    const row = { id: randomUUID(), created_at: new Date().toISOString(), ...(table === 'daily_logs' ? { nutrition_logged: true } : {}), ...input };
                    rows.push(row);
                    result.push(row);
                }
            }
            return reply(result);
        }
        const hit = rows.filter(r => matches(r, params));
        if (method === 'PATCH') hit.forEach(r => Object.assign(r, body));
        if (method === 'DELETE') backend.db[table] = rows.filter(r => !hit.includes(r));
        return reply(hit);
    });
    return backend;
}

/** `backend` fixture: signed in, onboarding dismissed, seeded with a few days of data. */
export const test = base.extend<{ backend: FakeBackend }>({
    backend: [async ({ page }, use) => {
        const claims = Buffer.from(JSON.stringify({ sub: USER_ID, exp: 4102444800 })).toString('base64url');
        const session = { access_token: `x.${claims}.x`, refresh_token: 'r', token_type: 'bearer', expires_in: 999999, expires_at: 4102444800, user: { id: USER_ID, email: 'test@example.com', user_metadata: {}, aud: 'authenticated' } };
        await page.addInitScript(s => {
            localStorage.setItem('E2E_TEST_SESSION', s);
            localStorage.setItem('sb-127-auth-token', s);
            localStorage.setItem('has_seen_tutorial_v1', 'true');
            localStorage.setItem('lifelogger_seen_version', '99');
        }, JSON.stringify(session));
        await use(await install(page));
    }, { auto: true }],
});

export { expect };
