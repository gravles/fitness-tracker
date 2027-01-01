'use client';

import { useEffect, useState } from 'react';
import { Check, Loader2, Search, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import {
    createSavedMeal, deleteFavoriteFood, deleteSavedMeal, getFavoriteFoods, getRecentFoods, getSavedMeals, incrementSavedMealUseCount,
    type FavoriteFood, type FoodItem, type SavedMeal,
} from '@/lib/api';
import { confirm } from '@/components/ConfirmDialog';
import { Button, LoadError, Modal, SegmentedTabs } from '@/components/ui';
import { itemQuantity } from '@/lib/food-merge';

interface FoodSelectorProps {
    onClose: () => void;
    onSelect: (items: FoodItem[]) => void;
}

type Tab = 'recent' | 'favorites' | 'meals';

const TABS: { value: Tab; label: string }[] = [
    { value: 'favorites', label: 'Favorites' },
    { value: 'recent', label: 'Recent' },
    { value: 'meals', label: 'Meals' },
];
const EMPTY: Record<Tab, string> = {
    recent: 'Foods you log will show up here.',
    favorites: 'No favorites yet. Open the ⋯ menu on any logged food and choose Favorite.',
    meals: 'No saved meals yet. Select two or more foods, then tap "Save as meal".',
};

const keyOf = (item: { name: string }) => item.name.trim().toLowerCase();
const scaled = (item: FoodItem, key: 'calories' | 'protein') => Math.round((Number(item[key]) || 0) * itemQuantity(item));

/** Pick anything eaten before. The selection carries across tabs and searches. */
export function FoodSelector({ onClose, onSelect }: FoodSelectorProps) {
    const [chosenTab, setTab] = useState<Tab | null>(null);
    const [loading, setLoading] = useState(true);
    const [failed, setFailed] = useState<Set<Tab>>(new Set());
    const [favorites, setFavorites] = useState<FavoriteFood[]>([]);
    const [recent, setRecent] = useState<FoodItem[]>([]);
    const [meals, setMeals] = useState<SavedMeal[]>([]);
    const [search, setSearch] = useState('');
    const [selected, setSelected] = useState<Map<string, FoodItem>>(new Map());
    const [mealName, setMealName] = useState<string | null>(null); // null = not naming a meal
    const [savingMeal, setSavingMeal] = useState(false);

    async function load() {
        // Each list stands alone: a failed one must not hide the others
        const [fav, rec, saved] = await Promise.allSettled([getFavoriteFoods(), getRecentFoods(), getSavedMeals()]);
        const bad = new Set<Tab>();
        if (fav.status === 'fulfilled') setFavorites(fav.value ?? []); else bad.add('favorites');
        if (rec.status === 'fulfilled') setRecent(rec.value ?? []); else bad.add('recent');
        if (saved.status === 'fulfilled') setMeals(saved.value ?? []); else bad.add('meals');
        setFailed(bad);
        setLoading(false);
    }
    useEffect(() => { load(); }, []);

    // Favorites first, unless there are none yet
    const tab: Tab = chosenTab ?? (loading || favorites.length > 0 ? 'favorites' : 'recent');

    function toggle(item: FoodItem) {
        setSelected(prev => {
            const next = new Map(prev);
            if (!next.delete(keyOf(item))) next.set(keyOf(item), item);
            return next;
        });
    }

    async function removeFavorite(item: FavoriteFood) {
        if (!await confirm({ title: 'Remove favorite?', message: `${item.name} will no longer be in your favorites. Your log isn't affected.` })) return;
        try {
            await deleteFavoriteFood(item.id);
            setFavorites(list => list.filter(f => f.id !== item.id));
        } catch (e) {
            console.error(e);
            toast.error("Couldn't remove that favorite");
        }
    }

    async function removeMeal(meal: SavedMeal) {
        if (!await confirm({ title: 'Delete meal?', message: `Delete "${meal.name}"? Your log isn't affected.`, danger: true })) return;
        try {
            await deleteSavedMeal(meal.id);
            setMeals(list => list.filter(m => m.id !== meal.id));
        } catch (e) {
            console.error(e);
            toast.error("Couldn't delete that meal");
        }
    }

    async function saveMeal() {
        const name = mealName?.trim();
        if (!name) return;
        setSavingMeal(true);
        try {
            await createSavedMeal(name, [...selected.values()]);
            toast.success(`Saved "${name}"`);
            setMealName(null);
            setMeals(await getSavedMeals());
        } catch (e) {
            console.error(e);
            toast.error("Couldn't save that meal");
        } finally {
            setSavingMeal(false);
        }
    }

    const matches = (i: { name: string }) => i.name.toLowerCase().includes(search.trim().toLowerCase());
    const foods: FoodItem[] = (tab === 'favorites' ? favorites as unknown as FoodItem[] : recent).filter(matches);
    const shownMeals = meals.filter(matches);
    const isEmpty = tab === 'meals' ? shownMeals.length === 0 : foods.length === 0;
    const total = [...selected.values()].reduce((sum, i) => sum + scaled(i, 'calories'), 0);
    const deleteButton = 'tap-target shrink-0 rounded-xl focus-ring text-[var(--color-text-muted)]';

    return (
        <Modal isOpen onClose={onClose} aria-label="Select food" size="md" zTier="top" padding={false} className="flex flex-col h-[85dvh] overflow-hidden">
            <div className="p-4 pb-3 space-y-3 border-b border-[var(--color-border-light)]">
                <div className="flex items-center gap-2">
                    <SegmentedTabs options={TABS} value={tab} onChange={setTab} aria-label="Food lists" className="flex-1" />
                    <button type="button" onClick={onClose} aria-label="Close" className={deleteButton}>
                        <X className="w-5 h-5" aria-hidden="true" />
                    </button>
                </div>
                <div className="relative">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-muted)]" aria-hidden="true" />
                    <input
                        type="search"
                        aria-label="Search foods"
                        placeholder="Search"
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        className="w-full h-12 pl-10 pr-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-subtle)] text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus-ring"
                    />
                </div>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain p-2">
                {loading ? (
                    <div className="py-10 flex justify-center"><Loader2 className="w-8 h-8 animate-spin text-[var(--color-text-muted)]" aria-label="Loading foods" /></div>
                ) : failed.has(tab) ? (
                    <LoadError onRetry={load} />
                ) : isEmpty ? (
                    <p className="px-6 py-10 text-center text-sm text-[var(--color-text-secondary)]">{search ? `Nothing matches "${search}".` : EMPTY[tab]}</p>
                ) : tab === 'meals' ? (
                    <ul>
                        {shownMeals.map(meal => (
                            <li key={meal.id} className="flex items-center gap-2 px-2 py-1.5">
                                <div className="flex-1 min-w-0">
                                    <p className="font-semibold text-[var(--color-text)] truncate">{meal.name}</p>
                                    <p className="text-sm tabular-nums text-[var(--color-text-muted)]">{meal.total_calories} kcal · {meal.total_protein}g protein · {meal.food_items.length} items</p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => {
                                        incrementSavedMealUseCount(meal.id).catch(e => console.error('Use count not updated', e));
                                        onSelect(meal.food_items);
                                    }}
                                    aria-label={`Log ${meal.name}`}
                                    className="tap-target px-4 rounded-xl text-sm font-bold text-white focus-ring"
                                    style={{ background: 'var(--color-primary-strong)' }}
                                >
                                    Log
                                </button>
                                <button type="button" onClick={() => removeMeal(meal)} aria-label={`Delete ${meal.name}`} className={deleteButton}>
                                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                                </button>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <ul>
                        {foods.map(item => {
                            const on = selected.has(keyOf(item));
                            return (
                                <li key={item.id ?? keyOf(item)} className="flex items-center">
                                    <button
                                        type="button"
                                        role="checkbox"
                                        aria-checked={on}
                                        onClick={() => toggle(item)}
                                        className="flex-1 min-w-0 min-h-[56px] px-2 py-1.5 flex items-center gap-3 text-left rounded-xl focus-ring"
                                        style={on ? { background: 'var(--color-gold-muted)' } : undefined}
                                    >
                                        <span
                                            aria-hidden="true"
                                            className="w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0"
                                            style={{ borderColor: on ? 'var(--color-gold)' : 'var(--color-border)', background: on ? 'var(--color-gold)' : 'transparent' }}
                                        >
                                            {on && <Check className="w-4 h-4" strokeWidth={3} style={{ color: 'var(--color-navy)' }} />}
                                        </span>
                                        <span className="min-w-0">
                                            <span className="block font-semibold text-[var(--color-text)] truncate">{item.name}</span>
                                            <span className="block text-sm tabular-nums text-[var(--color-text-muted)] truncate">
                                                {[`${scaled(item, 'calories')} kcal`, `${scaled(item, 'protein')}g protein`, item.portion_estimate].filter(Boolean).join(' · ')}
                                            </span>
                                        </span>
                                    </button>
                                    {tab === 'favorites' && (
                                        <button type="button" onClick={() => removeFavorite(item as unknown as FavoriteFood)} aria-label={`Remove ${item.name} from favorites`} className={deleteButton}>
                                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                                        </button>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>

            {selected.size > 0 && (
                <div className="p-4 pb-safe space-y-2 border-t border-[var(--color-border-light)]">
                    {mealName !== null ? (
                        <form className="flex gap-2" onSubmit={e => { e.preventDefault(); saveMeal(); }}>
                            <input
                                autoFocus
                                value={mealName}
                                onChange={e => setMealName(e.target.value)}
                                onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setMealName(null); } }}
                                aria-label="Meal name"
                                placeholder="Name this meal"
                                className="flex-1 min-w-0 h-12 px-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-subtle)] text-[var(--color-text)] focus-ring"
                            />
                            <Button type="submit" disabled={!mealName.trim() || savingMeal}>{savingMeal ? 'Saving…' : 'Save'}</Button>
                        </form>
                    ) : selected.size >= 2 && (
                        <Button variant="ghost" fullWidth onClick={() => setMealName('')}>Save as meal</Button>
                    )}
                    <Button fullWidth onClick={() => onSelect([...selected.values()])}>
                        Add {selected.size} item{selected.size > 1 ? 's' : ''} · {total} kcal
                    </Button>
                </div>
            )}
        </Modal>
    );
}
