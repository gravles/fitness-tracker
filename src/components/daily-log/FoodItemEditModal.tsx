'use client';

import { useId, useState } from 'react';
import { format } from 'date-fns';
import { Minus, Plus } from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';
import { Button, Modal } from '@/components/ui';
import { FoodItem } from '@/lib/api';
import { itemQuantity } from '@/lib/food-merge';

interface Props {
    item: FoodItem;
    /** The day (yyyy-MM-dd) this entry currently lives on */
    entryDate?: string;
    /** Show a date field and report moves to another day via onSave's targetDate */
    allowDateMove?: boolean;
    /** targetDate is set only when the user moved the entry to a different day */
    onSave: (updated: FoodItem, targetDate?: string) => void;
    onClose: () => void;
}

type MacroKey = 'calories' | 'protein' | 'carbs' | 'fat';

const num = (text: string) => {
    const parsed = parseFloat(text.replace(',', '.'));
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
};

const fieldClass = 'w-full p-3 rounded-xl border text-sm font-semibold text-[var(--color-text)] bg-[var(--color-bg-subtle)] border-[var(--color-border)] focus-ring';
const labelClass = 'block text-xs font-semibold mb-1 text-[var(--color-text-secondary)]';

/**
 * Food entry editor: portion first (the usual edit), then name, time and macros.
 * Macros are per portion; the totals row shows the scaled result live.
 * Numbers stay as text while typing so "0.35" and an empty field both work.
 */
export function FoodItemEditModal({ item, entryDate, allowDateMove = false, onSave, onClose }: Props) {
    const { t } = useLanguage();
    const id = useId();
    const [name, setName] = useState(item.name);
    const [portion, setPortion] = useState(item.portion_estimate ?? '');
    const [quantity, setQuantity] = useState(String(itemQuantity(item)));
    const [macros, setMacros] = useState<Record<MacroKey, string>>({
        calories: String(item.calories ?? 0),
        protein: String(item.protein ?? 0),
        carbs: String(item.carbs ?? 0),
        fat: String(item.fat ?? 0),
    });
    const loggedAt = item.logged_at ? new Date(item.logged_at) : null;
    // The day it is filed under wins over its timestamp: older re-logged entries
    // carry another day's stamp, and must not move just because they were edited
    const [date, setDate] = useState(entryDate ?? (loggedAt ? format(loggedAt, 'yyyy-MM-dd') : ''));
    const [time, setTime] = useState(loggedAt ? format(loggedAt, 'HH:mm') : '');

    const qty = num(quantity);
    const total = (key: MacroKey) => Math.round(num(macros[key]) * qty);
    const step = (by: number) => setQuantity(String(Math.max(0.25, Math.round((qty + by) * 100) / 100)));

    function handleSave() {
        const updated: FoodItem = {
            ...item,
            name: name.trim() || item.name,
            quantity: qty || 1,
            calories: num(macros.calories),
            protein: num(macros.protein),
            carbs: num(macros.carbs),
            fat: num(macros.fat),
        };
        if (portion.trim()) updated.portion_estimate = portion.trim();
        else delete updated.portion_estimate;
        if (date && time) updated.logged_at = new Date(`${date}T${time}:00`).toISOString();
        onSave(updated, allowDateMove && entryDate && date && date !== entryDate ? date : undefined);
    }

    const macroFields: { key: MacroKey; label: string }[] = [
        { key: 'calories', label: t.nutrition.calPerUnit },
        { key: 'protein', label: t.nutrition.proteinG },
        { key: 'carbs', label: t.nutrition.carbsG },
        { key: 'fat', label: t.nutrition.fatG },
    ];

    return (
        <Modal isOpen onClose={onClose} title={t.nutrition.editFoodItem} size="sm" zTier="top">
            <div className="space-y-4">
                <div>
                    <label htmlFor={`${id}-qty`} className={labelClass}>{t.nutrition.quantity}</label>
                    <div className="flex items-center gap-2">
                        <button type="button" onClick={() => step(-0.5)} aria-label="Less" className="tap-target rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-subtle)] text-[var(--color-text)] w-12 h-12 focus-ring">
                            <Minus className="w-5 h-5" aria-hidden="true" />
                        </button>
                        <input
                            id={`${id}-qty`}
                            type="number"
                            inputMode="decimal"
                            step="any"
                            min="0"
                            value={quantity}
                            onChange={e => setQuantity(e.target.value)}
                            onFocus={e => e.target.select()}
                            className={`${fieldClass} text-center tabular-nums`}
                        />
                        <button type="button" onClick={() => step(0.5)} aria-label="More" className="tap-target rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-subtle)] text-[var(--color-text)] w-12 h-12 focus-ring">
                            <Plus className="w-5 h-5" aria-hidden="true" />
                        </button>
                    </div>
                    <div
                        className="mt-2 flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl"
                        style={{ background: 'var(--color-gold-muted)', border: '1px solid var(--color-gold-border)' }}
                        aria-live="polite"
                    >
                        <span className="text-xs font-semibold" style={{ color: 'var(--color-gold-text)' }}>Total</span>
                        <span className="text-xs font-semibold tabular-nums text-[var(--color-text)]">
                            {total('calories')} kcal · {total('protein')}g P · {total('carbs')}g C · {total('fat')}g F
                        </span>
                    </div>
                </div>

                <div>
                    <label htmlFor={`${id}-name`} className={labelClass}>{t.nutrition.name}</label>
                    <input id={`${id}-name`} type="text" value={name} onChange={e => setName(e.target.value)} className={fieldClass} />
                </div>

                {(entryDate || loggedAt) && (
                    <div className="grid grid-cols-2 gap-3">
                        {allowDateMove && (
                            <div>
                                <label htmlFor={`${id}-date`} className={labelClass}>Date</label>
                                <input id={`${id}-date`} type="date" value={date} onChange={e => setDate(e.target.value)} className={fieldClass} />
                            </div>
                        )}
                        <div>
                            <label htmlFor={`${id}-time`} className={labelClass}>Time</label>
                            <input id={`${id}-time`} type="time" value={time} onChange={e => setTime(e.target.value)} className={fieldClass} />
                        </div>
                    </div>
                )}

                <div>
                    <label htmlFor={`${id}-portion`} className={labelClass}>{t.nutrition.portionUnit}</label>
                    <input id={`${id}-portion`} type="text" value={portion} onChange={e => setPortion(e.target.value)} placeholder="e.g. 1 slice" className={fieldClass} />
                </div>

                <div className="grid grid-cols-2 gap-3">
                    {macroFields.map(({ key, label }) => (
                        <div key={key}>
                            <label htmlFor={`${id}-${key}`} className={labelClass}>{label}</label>
                            <input
                                id={`${id}-${key}`}
                                type="number"
                                inputMode="decimal"
                                step="any"
                                min="0"
                                value={macros[key]}
                                onChange={e => setMacros(m => ({ ...m, [key]: e.target.value }))}
                                onFocus={e => e.target.select()}
                                className={`${fieldClass} tabular-nums`}
                            />
                        </div>
                    ))}
                </div>

                <Button fullWidth onClick={handleSave}>{t.nutrition.saveChanges}</Button>
            </div>
        </Modal>
    );
}
