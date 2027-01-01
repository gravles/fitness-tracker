import type { FoodItem } from './api';

export interface FoodDay { date: string; food_items: FoodItem[] | null }

const nameKey = (name: string) => name.trim().toLowerCase();
const DAY_MS = 86_400_000;

/**
 * Foods worth one tap right now: eaten at least twice lately, favoring recent
 * days and this time of day, leaving out what the day already has.
 * `hour` is null when catching up on another day, where the clock says nothing.
 */
export function rankUsuals(days: FoodDay[], opts: { today: string; hour: number | null; already: FoodItem[]; limit?: number }): FoodItem[] {
    const { today, hour, already, limit = 8 } = opts;
    const taken = new Set(already.map(i => nameKey(i.name)));
    const found = new Map<string, { item: FoodItem; latest: string; days: number; score: number }>();

    for (const { date, food_items } of days) {
        const age = Math.max(0, (Date.parse(today) - Date.parse(date)) / DAY_MS);
        const seen = new Set<string>();
        for (const item of food_items ?? []) {
            const key = nameKey(item.name ?? '');
            if (!key || seen.has(key) || taken.has(key)) continue;
            seen.add(key);
            let weight = Math.exp(-age / 14);
            if (hour !== null && item.logged_at) {
                const at = new Date(item.logged_at);
                const gap = Math.abs(at.getHours() + at.getMinutes() / 60 - hour);
                if (Math.min(gap, 24 - gap) <= 2) weight *= 4;
            }
            const entry = found.get(key) ?? { item, latest: date, days: 0, score: 0 };
            if (date > entry.latest) { entry.item = item; entry.latest = date; }
            entry.days += 1;
            entry.score += weight;
            found.set(key, entry);
        }
    }
    return [...found.values()]
        .filter(e => e.days >= 2)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit)
        .map(e => e.item);
}
