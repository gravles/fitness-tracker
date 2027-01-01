import { describe, it, expect } from 'vitest';
import { rankUsuals, type FoodDay } from '../usuals';
import type { FoodItem } from '../api';

const at = (date: string, hour: number) => new Date(`${date}T${String(hour).padStart(2, '0')}:00:00`).toISOString();
const item = (name: string, date: string, hour: number, calories = 100) => ({ name, calories, protein: 1, carbs: 1, fat: 1, logged_at: at(date, hour) }) as FoodItem;
const day = (date: string, ...items: [string, number, number?][]): FoodDay => ({ date, food_items: items.map(([n, h, c]) => item(n, date, h, c)) });
const names = (items: FoodItem[]) => items.map(i => i.name);

const days = [
    day('2026-12-30', ['Shake', 7, 250], ['Chicken', 18], ['Once', 7]),
    day('2026-12-31', ['Shake', 7, 260], ['Chicken', 18]),
    day('2027-01-01', ['shake ', 8, 270], ['Chicken', 18]),
];

describe('rankUsuals', () => {
    it('puts this time of day first and needs at least two days', () => {
        expect(names(rankUsuals(days, { today: '2027-01-02', hour: 7.5, already: [] }))).toEqual(['shake ', 'Chicken']);
        expect(names(rankUsuals(days, { today: '2027-01-02', hour: 18, already: [] }))[0]).toBe('Chicken');
    });
    it('uses the latest portion and hides what is already logged', () => {
        expect(rankUsuals(days, { today: '2027-01-02', hour: 7, already: [] })[0].calories).toBe(270);
        expect(names(rankUsuals(days, { today: '2027-01-02', hour: 7, already: [item('SHAKE', '2027-01-02', 7)] }))).toEqual(['Chicken']);
    });
    it('copes with empty days', () => {
        expect(rankUsuals([{ date: '2027-01-01', food_items: null }], { today: '2027-01-02', hour: null, already: [] })).toEqual([]);
    });
});
