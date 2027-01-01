/**
 * Food log changes expressed as operations instead of whole-day snapshots.
 * An operation is applied to whatever the day holds at save time, so a stale
 * screen, a second device or an offline replay can never wipe other entries.
 */
import { format } from 'date-fns';
import type { DailyLog, FoodItem } from './api';
import { foodTotals } from './food-merge';
import { hasFood } from './nutrition-status';

export type FoodOp =
    | { kind: 'append'; date: string; items: FoodItem[] }
    | { kind: 'replace'; date: string; target: FoodItem; updated: FoodItem }
    | { kind: 'remove'; date: string; target: FoodItem };

/** The entry being edited no longer exists on the day it was edited from. */
export class EntryGoneError extends Error {
    constructor() {
        super('That entry was changed somewhere else. Refresh and try again.');
        this.name = 'EntryGoneError';
    }
}

/** Key order differs between a JSONB round trip and local objects. */
function canonical(value: unknown): string {
    if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
    if (value && typeof value === 'object') {
        return `{${Object.entries(value as Record<string, unknown>)
            .filter(([, v]) => v !== undefined)
            .sort(([a], [b]) => (a < b ? -1 : 1))
            .map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`)
            .join(',')}}`;
    }
    return JSON.stringify(value) ?? 'null';
}

/** Exact match first; ids are only trusted when unique (older entries share copied ids). */
function locate(items: FoodItem[], target: FoodItem): number {
    const key = canonical(target);
    const exact = items.findIndex(i => canonical(i) === key);
    if (exact !== -1) return exact;
    if (!target.id) return -1;
    const sameId = items.flatMap((i, idx) => (i.id === target.id ? [idx] : []));
    return sameId.length === 1 ? sameId[0] : -1;
}

/** Returns the new list, or null when the operation has already been applied. */
export function applyFoodOp(items: FoodItem[], op: FoodOp): FoodItem[] | null {
    if (op.kind === 'append') {
        const existing = new Set(items.map(i => i.id).filter(Boolean));
        const fresh = op.items.filter(i => !i.id || !existing.has(i.id));
        return fresh.length ? [...items, ...fresh] : null;
    }
    const at = locate(items, op.target);
    if (op.kind === 'remove') return at === -1 ? null : items.filter((_, i) => i !== at);
    if (at === -1) throw new EntryGoneError();
    return items.map((item, i) => (i === at ? op.updated : item));
}

/** The daily_logs columns that change when the food list changes. */
export function foodPatch(current: DailyLog | null, items: FoodItem[]): Partial<DailyLog> {
    const totals = foodTotals(items);
    const patch: Partial<DailyLog> = {
        food_items: items,
        calories: totals.calories,
        protein_grams: totals.protein,
        carbs_grams: totals.carbs,
        fat_grams: totals.fat,
    };
    // The column defaults to true, so the first entry of a day must clear it:
    // "all logged" is something only the user says.
    if (!hasFood(current) || items.length === 0) patch.nutrition_logged = false;
    return patch;
}

/** Now for today; the same clock time on the viewed day when catching up on an earlier one. */
export function loggedAtFor(date: string, now: Date = new Date()): string {
    if (date === format(now, 'yyyy-MM-dd')) return now.toISOString();
    return new Date(`${date}T${format(now, 'HH:mm:ss')}`).toISOString();
}

/**
 * A new log entry from a favorite, a recent food or a saved meal: same food and
 * portion, but its own identity and time rather than the original's.
 */
export function asNewEntry(item: FoodItem, date: string, now: Date = new Date()): FoodItem {
    const entry = { ...item };
    for (const key of ['user_id', 'created_at', 'updated_at', 'use_count']) delete entry[key];
    entry.id = crypto.randomUUID();
    entry.logged_at = loggedAtFor(date, now);
    return entry;
}
