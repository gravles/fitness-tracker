import { describe, it, expect } from 'vitest';
import { applyFoodOp, asNewEntry, EntryGoneError, foodPatch, loggedAtFor } from '../food-ops';
import { hasFood, isFoodDayComplete } from '../nutrition-status';
import type { FoodItem } from '../api';

const item = (id: string, name = id): FoodItem => ({ id, name, calories: 100, protein: 10, carbs: 5, fat: 2, quantity: 1 }) as FoodItem;
const date = '2026-12-30';

describe('applyFoodOp', () => {
    it('appends to whatever the day holds now', () => {
        expect(applyFoodOp([item('a'), item('b')], { kind: 'append', date, items: [item('c')] })?.map(i => i.id)).toEqual(['a', 'b', 'c']);
    });
    it('is safe to replay', () => {
        expect(applyFoodOp([item('a')], { kind: 'append', date, items: [item('a')] })).toBeNull();
        expect(applyFoodOp([item('b')], { kind: 'remove', date, target: item('a') })).toBeNull();
    });
    it('matches entries regardless of key order', () => {
        const stored = { quantity: 1, fat: 2, carbs: 5, protein: 10, calories: 100, name: 'Egg' } as FoodItem;
        const target = { name: 'Egg', calories: 100, protein: 10, carbs: 5, fat: 2, quantity: 1 } as FoodItem;
        expect(applyFoodOp([stored], { kind: 'remove', date, target })).toEqual([]);
    });
    it('removes only one of two identical entries', () => {
        expect(applyFoodOp([item('a'), item('a')], { kind: 'remove', date, target: item('a') })).toHaveLength(1);
    });
    it('does not guess between entries that share an id', () => {
        const op = { kind: 'replace' as const, date, target: item('a', 'gone'), updated: item('a', 'new') };
        expect(() => applyFoodOp([item('a', 'x'), item('a', 'y')], op)).toThrow(EntryGoneError);
    });
});

describe('foodPatch', () => {
    it('clears the default-true flag on the first food of a day, and keeps it after', () => {
        expect(foodPatch(null, [item('a')]).nutrition_logged).toBe(false);
        expect(foodPatch({ date, calories: 100 }, [item('a'), item('b')])).not.toHaveProperty('nutrition_logged');
        expect(foodPatch({ date, calories: 100 }, []).nutrition_logged).toBe(false);
    });
});

describe('asNewEntry', () => {
    it('gives a re-logged food its own id and time', () => {
        const now = new Date(2026, 11, 30, 8, 15);
        const entry = asNewEntry({ ...item('a'), logged_at: '2026-12-01T00:00:00Z', use_count: 4 }, date, now);
        expect(entry.id).not.toBe('a');
        expect(entry.logged_at).toBe(now.toISOString());
        expect(entry).not.toHaveProperty('use_count');
    });
    it('stamps catch-up entries on the day being viewed', () => {
        expect(new Date(loggedAtFor('2026-12-28', new Date(2026, 11, 30, 8, 15))).getDate()).toBe(28);
    });
});

describe('nutrition status', () => {
    it('needs food before a day can be complete', () => {
        expect(isFoodDayComplete({ nutrition_logged: true })).toBe(false);
        expect(isFoodDayComplete({ nutrition_logged: true, calories: 1800 })).toBe(true);
        expect(hasFood(null)).toBe(false);
    });
});
