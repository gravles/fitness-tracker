'use client';

import { useState } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import { Button, Modal } from '@/components/ui';
import { FoodItemEditModal } from '@/components/daily-log/FoodItemEditModal';
import type { FoodItem } from '@/lib/api';
import { foodTotals, itemQuantity } from '@/lib/food-merge';
import { haptics } from '@/lib/haptics';

interface Props {
  items: FoodItem[];
  /** What was heard or typed, so a mishearing is obvious */
  heard?: string;
  /** Standard drinks detected */
  drinks: number;
  onConfirm: (items: FoodItem[], drinks: number) => void;
  onClose: () => void;
}

/** Check what the AI understood before it goes in the log. */
export function ReviewSheet({ items: initial, heard, drinks: initialDrinks, onConfirm, onClose }: Props) {
  const [items, setItems] = useState(initial);
  const [drinks, setDrinks] = useState(initialDrinks);
  const [editing, setEditing] = useState<number | null>(null);
  const totals = foodTotals(items);

  const replace = (index: number, patch: Partial<FoodItem>) => setItems(list => list.map((x, i) => (i === index ? { ...x, ...patch } : x)));
  const step = (index: number, by: number) => {
    haptics.tap();
    replace(index, { quantity: Math.max(0.5, itemQuantity(items[index]) + by) });
  };
  const stepper = 'tap-target rounded-xl focus-ring text-[var(--color-text)]';
  const stepperStyle = { background: 'var(--color-bg-subtle)', border: '1px solid var(--color-border)' };

  return (
    <Modal isOpen onClose={onClose} title="Does this look right?" size="sm">
      {heard && <p className="-mt-2 mb-4 text-sm text-[var(--color-text-secondary)]">“{heard}”</p>}

      <ul className="space-y-4">
        {items.map((item, i) => {
          const quantity = itemQuantity(item);
          return (
            <li key={i}>
              <div className="flex items-start gap-1">
                <button type="button" onClick={() => setEditing(i)} aria-label={`Edit ${item.name}`} className="flex-1 min-w-0 min-h-[44px] text-left rounded-lg focus-ring">
                  <span className="block font-semibold text-[var(--color-text)]">{item.name}</span>
                  <span className="block text-sm tabular-nums text-[var(--color-text-muted)]">
                    {[item.portion_estimate, `${Math.round((item.calories || 0) * quantity)} kcal`, `${Math.round((item.protein || 0) * quantity)}g protein`].filter(Boolean).join(' · ')}
                  </span>
                </button>
                <button type="button" onClick={() => setItems(list => list.filter((_, j) => j !== i))} aria-label={`Remove ${item.name}`} className="tap-target rounded-xl focus-ring text-[var(--color-text-muted)]">
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
              <div className="mt-1 flex items-center gap-2" role="group" aria-label={`${item.name} portions`}>
                <button type="button" className={stepper} style={stepperStyle} onClick={() => step(i, -0.5)} aria-label="Half a portion less"><Minus className="w-4 h-4" aria-hidden="true" /></button>
                <span className="w-12 text-center font-semibold tabular-nums text-[var(--color-text)]">{quantity}×</span>
                <button type="button" className={stepper} style={stepperStyle} onClick={() => step(i, 0.5)} aria-label="Half a portion more"><Plus className="w-4 h-4" aria-hidden="true" /></button>
              </div>
            </li>
          );
        })}
      </ul>

      {initialDrinks > 0 && (
        <label className="mt-4 flex items-center gap-3 min-h-[44px] text-sm text-[var(--color-text)]">
          <input type="checkbox" checked={drinks > 0} onChange={e => setDrinks(e.target.checked ? initialDrinks : 0)} className="w-5 h-5" />
          Also count {initialDrinks} standard drink{initialDrinks === 1 ? '' : 's'}
        </label>
      )}

      <Button fullWidth className="mt-5" disabled={items.length === 0 && drinks === 0} onClick={() => onConfirm(items, drinks)}>
        {items.length ? `Log ${items.length > 1 ? `${items.length} items` : 'it'} · ${Math.round(totals.calories)} kcal` : drinks > 0 ? 'Log drinks' : 'Nothing to log'}
      </Button>

      {editing !== null && items[editing] && (
        <FoodItemEditModal
          item={items[editing]}
          onSave={updated => { replace(editing, updated); setEditing(null); }}
          onClose={() => setEditing(null)}
        />
      )}
    </Modal>
  );
}
