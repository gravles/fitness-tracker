import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

vi.mock('@/lib/api', () => ({
    getFavoriteFoods: vi.fn(),
    getRecentFoods: vi.fn(),
    getSavedMeals: vi.fn(),
    incrementSavedMealUseCount: vi.fn().mockResolvedValue(undefined),
    deleteFavoriteFood: vi.fn(),
    deleteSavedMeal: vi.fn(),
    createSavedMeal: vi.fn(),
}));

import { FoodSelector } from '../FoodSelector';
import * as api from '@/lib/api';

const food = (name: string, calories: number) => ({ id: name, name, calories, protein: 10, carbs: 0, fat: 0 });

describe('FoodSelector', () => {
    const onSelect = vi.fn();
    beforeEach(() => {
        vi.clearAllMocks();
        vi.mocked(api.getRecentFoods).mockResolvedValue([food('Bagel', 230)]);
        vi.mocked(api.getFavoriteFoods).mockResolvedValue([food('Cheese', 70)] as never);
        vi.mocked(api.getSavedMeals).mockResolvedValue([{ id: 'm', name: 'Lunch box', food_items: [food('Rice', 200)], total_calories: 200, total_protein: 10, use_count: 0 }] as never);
    });

    it('opens on favorites and keeps the selection across tabs', async () => {
        render(<FoodSelector onSelect={onSelect} onClose={() => {}} />);
        fireEvent.click(await screen.findByRole('checkbox', { name: /Cheese/ }));
        fireEvent.click(screen.getByRole('tab', { name: 'Recent' }));
        fireEvent.click(screen.getByRole('checkbox', { name: /Bagel/ }));
        fireEvent.click(screen.getByRole('button', { name: 'Add 2 items · 300 kcal' }));
        expect(onSelect.mock.calls[0][0].map((i: { name: string }) => i.name)).toEqual(['Cheese', 'Bagel']);
    });

    it('logs a saved meal in one tap', async () => {
        render(<FoodSelector onSelect={onSelect} onClose={() => {}} />);
        fireEvent.click(screen.getByRole('tab', { name: 'Meals' }));
        fireEvent.click(await screen.findByRole('button', { name: 'Log Lunch box' }));
        expect(onSelect).toHaveBeenCalledWith([expect.objectContaining({ name: 'Rice' })]);
    });

    it('opens on recent when there are no favorites', async () => {
        vi.mocked(api.getFavoriteFoods).mockResolvedValue([]);
        render(<FoodSelector onSelect={onSelect} onClose={() => {}} />);
        expect(await screen.findByRole('checkbox', { name: /Bagel/ })).toBeInTheDocument();
    });

    it('offers a retry for a list that failed, and keeps the others', async () => {
        vi.mocked(api.getRecentFoods).mockRejectedValue(new Error('offline'));
        render(<FoodSelector onSelect={onSelect} onClose={() => {}} />);
        expect(await screen.findByRole('checkbox', { name: /Cheese/ })).toBeInTheDocument();
        fireEvent.click(screen.getByRole('tab', { name: 'Recent' }));
        expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument();
    });
});
