import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { format } from 'date-fns';

type Row = Record<string, unknown>;
const db: Record<string, Row[]> = {};
let beforeUpdate: (() => void) | null = null;
let failReads = false;

/** Small in-memory stand-in that really filters, so the save logic is exercised end to end. */
function table(name: string) {
    const filters: ((r: Row) => boolean)[] = [];
    let action: 'select' | 'update' | 'insert' | 'delete' = 'select';
    let payload: Row = {};
    const run = () => {
        const rows = (db[name] ??= []);
        if (action === 'insert') {
            if (rows.some(r => r.date === payload.date && r.user_id === payload.user_id)) return { data: null, error: { code: '23505' } };
            rows.push({ ...payload });
            return { data: [payload], error: null };
        }
        if (action === 'select' && failReads && name === 'daily_logs') return { data: null, error: { message: 'down' } };
        if (action === 'update') { beforeUpdate?.(); beforeUpdate = null; }
        const hit = rows.filter(r => filters.every(f => f(r)));
        if (action === 'update') hit.forEach(r => Object.assign(r, payload));
        if (action === 'delete') db[name] = rows.filter(r => !hit.includes(r));
        return { data: hit.map(r => ({ ...r })), error: null };
    };
    const q: Record<string, unknown> = {
        select: () => q, order: () => q,
        update: (p: Row) => { action = 'update'; payload = p; return q; },
        insert: (p: Row) => { action = 'insert'; payload = p; return q; },
        delete: () => { action = 'delete'; return q; },
        eq: (k: string, v: unknown) => { filters.push(r => r[k] === v); return q; },
        gte: (k: string, v: string) => { filters.push(r => String(r[k]) >= v); return q; },
        lte: (k: string, v: string) => { filters.push(r => String(r[k]) <= v); return q; },
        maybeSingle: async () => { const { data, error } = run(); return { data: data?.[0] ?? null, error }; },
        then: (ok: (v: unknown) => unknown, no?: (e: unknown) => unknown) => Promise.resolve(run()).then(ok, no),
    };
    return q;
}
vi.mock('@/lib/supabase-admin', () => ({ supabaseAdmin: { from: (name: string) => table(name) } }));

import { GET, POST } from '../route';
import { DELETE } from '../key/route';
import { sha256 } from '@/lib/pairing';

const KEY = `ftk_${'a'.repeat(40)}`;
const DATE = format(new Date(), 'yyyy-MM-dd');
const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const item = (n: number, extra: Row = {}) => ({ id: id(n), name: `Food ${n}`, calories: 100, protein: 10, carbs: 1, fat: 1, quantity: 2, logged_at: new Date().toISOString(), source: 'voice', ...extra });
const request = (method: string, body?: unknown, key = KEY, query = '') => new NextRequest(`http://x/api/quick-log${query}`, {
    method, headers: { Authorization: `Bearer ${key}` }, ...(body ? { body: JSON.stringify(body) } : {}),
});
const post = (body: unknown) => POST(request('POST', body));

beforeEach(() => {
    for (const k of Object.keys(db)) delete db[k];
    beforeUpdate = null;
    failReads = false;
    db.mcp_api_keys = [{ user_id: 'u1', key_hash: sha256(KEY) }];
    db.daily_logs = [{ user_id: 'u1', date: DATE, food_items: [{ id: id(9), name: 'Eggs', calories: 140, protein: 12 }], calories: 140, protein_grams: 12, alcohol_drinks: 0, updated_at: 't0' }];
    db.user_settings = [{ user_id: 'u1', target_calories: 2300, target_protein: 180 }, { user_id: 'u2', target_calories: 1, target_protein: 1 }];
    db.favorite_foods = [{ user_id: 'u1', name: 'Cheese', calories: 70, protein: 5 }, { user_id: 'u2', name: 'Secret', calories: 1, protein: 1 }];
});

describe('/api/quick-log', () => {
    it('needs a valid key', async () => {
        expect((await GET(request('GET', undefined, 'ftk_wrong', `?date=${DATE}`))).status).toBe(401);
        expect((await POST(request('POST', { date: DATE, items: [item(1)] }, 'ftk_wrong'))).status).toBe(401);
    });

    it('returns goals and foods for the key owner only', async () => {
        const json = await (await GET(request('GET', undefined, KEY, `?date=${DATE}`))).json();
        expect(json).toMatchObject({ date: DATE, calories: 140, protein: 12, target_calories: 2300, target_protein: 180 });
        expect(json.foods.map((f: { name: string }) => f.name)).toEqual(['Cheese', 'Eggs']);
    });

    it('adds to the day, counts portions, and is safe to repeat', async () => {
        const body = { date: DATE, items: [item(1)], drinks: 1 };
        expect(await (await post(body)).json()).toEqual({ date: DATE, calories: 340, protein: 32 });
        expect(await (await post(body)).json()).toEqual({ date: DATE, calories: 340, protein: 32 });
        expect(db.daily_logs[0].food_items).toHaveLength(2);
        expect(db.daily_logs[0].alcohol_drinks).toBe(1);
    });

    it('keeps food another device adds at the same moment', async () => {
        beforeUpdate = () => Object.assign(db.daily_logs[0], { food_items: [...(db.daily_logs[0].food_items as Row[]), { id: id(8), name: 'Watch', calories: 50, protein: 1 }], updated_at: 't1' });
        await post({ date: DATE, items: [item(1)] });
        expect((db.daily_logs[0].food_items as Row[]).map(f => f.name)).toEqual(['Eggs', 'Watch', 'Food 1']);
    });

    it('refuses to save when the day cannot be read', async () => {
        failReads = true;
        expect((await post({ date: DATE, items: [item(1)] })).status).toBe(500);
        expect(db.daily_logs[0].food_items).toHaveLength(1);
    });

    it('creates the day when needed, and undoes', async () => {
        db.daily_logs = [];
        await post({ date: DATE, items: [item(1)] });
        expect(db.daily_logs[0]).toMatchObject({ user_id: 'u1', calories: 200, nutrition_logged: false });
        expect(await (await post({ date: DATE, remove: id(1) })).json()).toEqual({ date: DATE, calories: 0, protein: 0 });
        expect((await post({ date: DATE, remove: id(1) })).status).toBe(200);
    });

    it.each([
        [{ date: 'today', items: [item(1)] }],
        [{ date: DATE, items: [] }],
        [{ date: DATE, items: [item(1, { id: 'x' })] }],
        [{ date: DATE, items: [item(1, { calories: -5 })] }],
        [{ date: DATE, items: [item(1, { name: ' ' })] }],
        [{ date: DATE, items: [item(1)], drinks: 'lots' }],
    ])('rejects bad input %#', async body => {
        expect((await post(body)).status).toBe(400);
        expect(db.daily_logs[0].food_items).toHaveLength(1);
    });

    it('lets a device revoke only its own key', async () => {
        db.mcp_api_keys.push({ user_id: 'u2', key_hash: 'other' });
        await DELETE(request('DELETE'));
        expect(db.mcp_api_keys).toEqual([{ user_id: 'u2', key_hash: 'other' }]);
    });
});
