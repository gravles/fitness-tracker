/**
 * Server side of quick logging from native surfaces (the Android widget).
 * One read gives a surface everything it shows; writes are idempotent by entry
 * id, so a phone that retries after losing signal can never log twice.
 */
import { format, subDays, parseISO } from 'date-fns';
import { supabaseAdmin } from './supabase-admin';
import { applyFoodOp, foodPatch, type FoodOp } from './food-ops';
import { itemQuantity } from './food-merge';
import { rankUsuals, type FoodDay } from './usuals';
import type { DailyLog, FoodItem, FoodSource } from './api';

export class BadRequest extends Error {}

export interface QuickFood {
    name: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    quantity: number;
    portion_estimate?: string;
    favorite?: boolean;
}

export interface DayTotals {
    date: string;
    calories: number;
    protein: number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SOURCES: FoodSource[] = ['voice', 'barcode', 'manual'];
const HISTORY_DAYS = 90;
const USUALS_DAYS = 28;

const nameKey = (name: string) => name.trim().toLowerCase();

export function parseDate(value: unknown): string {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) {
        throw new BadRequest('date must be YYYY-MM-DD');
    }
    return value;
}

/** Trust nothing from the wire: this goes straight into the user's log. */
export function parseItems(value: unknown): FoodItem[] {
    if (!Array.isArray(value) || value.length === 0 || value.length > 30) throw new BadRequest('items must be a list of 1 to 30 foods');
    return value.map((raw): FoodItem => {
        const r = (raw ?? {}) as Record<string, unknown>;
        if (typeof r.id !== 'string' || !UUID.test(r.id)) throw new BadRequest('every item needs a unique id');
        if (typeof r.name !== 'string' || !r.name.trim()) throw new BadRequest('every item needs a name');
        const number = (key: string, max: number) => {
            const n = Number(r[key] ?? 0);
            if (!Number.isFinite(n) || n < 0 || n > max) throw new BadRequest(`${key} is out of range`);
            return Math.round(n * 10) / 10;
        };
        const quantity = r.quantity == null ? 1 : Number(r.quantity);
        if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 100) throw new BadRequest('quantity is out of range');
        if (typeof r.logged_at !== 'string' || Number.isNaN(Date.parse(r.logged_at))) throw new BadRequest('logged_at must be a timestamp');
        return {
            id: r.id,
            name: r.name.trim().slice(0, 200),
            calories: number('calories', 20000),
            protein: number('protein', 2000),
            carbs: number('carbs', 2000),
            fat: number('fat', 2000),
            quantity,
            ...(typeof r.portion_estimate === 'string' && r.portion_estimate.trim() ? { portion_estimate: r.portion_estimate.trim().slice(0, 100) } : {}),
            logged_at: new Date(r.logged_at).toISOString(),
            source: SOURCES.includes(r.source as FoodSource) ? (r.source as FoodSource) : 'manual',
        };
    });
}

async function readDay(userId: string, date: string): Promise<DailyLog | null> {
    const { data, error } = await supabaseAdmin.from('daily_logs').select('*').eq('user_id', userId).eq('date', date).maybeSingle();
    if (error) throw error; // never mistake "couldn't read" for "empty day"
    return data as DailyLog | null;
}

const totalsOf = (date: string, log: Partial<DailyLog> | null): DayTotals => ({
    date,
    calories: Math.round(log?.calories ?? 0),
    protein: Math.round(log?.protein_grams ?? 0),
});

/**
 * Apply one change to the day as it is now. The write only lands if nobody else
 * changed the day in between; otherwise it re-reads and tries again.
 */
export async function applyToDay(userId: string, op: FoodOp, drinks = 0): Promise<DayTotals> {
    for (let attempt = 0; attempt < 5; attempt++) {
        if (attempt > 0) await new Promise(r => setTimeout(r, 100 * attempt));
        const current = await readDay(userId, op.date);
        const items = applyFoodOp(current?.food_items ?? [], op);
        if (!items) return totalsOf(op.date, current); // already applied
        const row = {
            ...foodPatch(current, items),
            // Counted only together with new entries, so a retry can't add them twice
            ...(drinks > 0 ? { alcohol_drinks: (current?.alcohol_drinks ?? 0) + drinks } : {}),
            updated_at: new Date().toISOString(),
        };
        if (current) {
            const { data, error } = await supabaseAdmin.from('daily_logs').update(row)
                .eq('user_id', userId).eq('date', op.date).eq('updated_at', current.updated_at as string).select();
            if (error) throw error;
            if (data?.length) return totalsOf(op.date, row);
        } else {
            const { error } = await supabaseAdmin.from('daily_logs').insert({ ...row, user_id: userId, date: op.date });
            if (!error) return totalsOf(op.date, row);
            if (error.code !== '23505') throw error; // someone else created the day first
        }
    }
    throw new Error('The day kept changing. Try again.');
}

const toQuickFood = (item: FoodItem, favorite?: boolean): QuickFood => ({
    name: item.name,
    calories: Number(item.calories) || 0,
    protein: Number(item.protein) || 0,
    carbs: Number(item.carbs) || 0,
    fat: Number(item.fat) || 0,
    quantity: itemQuantity(item),
    ...(item.portion_estimate ? { portion_estimate: item.portion_estimate } : {}),
    ...(favorite ? { favorite } : {}),
});

/** Everything the widget and its food list show, in one round trip. */
export async function quickLogState(userId: string, date: string) {
    const since = (days: number) => format(subDays(parseISO(date), days), 'yyyy-MM-dd');
    const [logs, settings, favorites] = await Promise.all([
        supabaseAdmin.from('daily_logs').select('date, food_items, calories, protein_grams').eq('user_id', userId).gte('date', since(HISTORY_DAYS)).lte('date', date).order('date', { ascending: false }),
        supabaseAdmin.from('user_settings').select('target_calories, target_protein').eq('user_id', userId).maybeSingle(),
        supabaseAdmin.from('favorite_foods').select('*').eq('user_id', userId).order('name', { ascending: true }),
    ]);
    for (const { error } of [logs, settings, favorites]) if (error) throw error;

    const days = (logs.data ?? []) as (FoodDay & Partial<DailyLog>)[];
    const today = days.find(d => d.date === date) ?? null;
    const recentDays = days.filter(d => d.date >= since(USUALS_DAYS));

    // Both clocks are this server's, so the time-of-day gap is right in any time zone
    const now = new Date();
    const usuals = rankUsuals(recentDays, { today: date, hour: now.getHours() + now.getMinutes() / 60, already: today?.food_items ?? [], limit: 6 });

    const foods: QuickFood[] = ((favorites.data ?? []) as FoodItem[]).map(f => toQuickFood(f, true));
    const seen = new Set(foods.map(f => nameKey(f.name)));
    for (const day of days) {
        for (const item of [...(day.food_items ?? [])].reverse()) {
            if (!item?.name || seen.has(nameKey(item.name))) continue;
            seen.add(nameKey(item.name));
            foods.push(toQuickFood(item));
        }
    }

    return {
        ...totalsOf(date, today),
        target_calories: settings.data?.target_calories ?? null,
        target_protein: settings.data?.target_protein ?? null,
        usuals: usuals.map(i => toQuickFood(i)),
        foods: foods.slice(0, 150),
    };
}
