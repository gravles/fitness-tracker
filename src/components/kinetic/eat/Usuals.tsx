'use client';

import { Plus } from 'lucide-react';
import type { FoodItem } from '@/lib/api';
import { itemQuantity } from '@/lib/food-merge';

interface Props {
  items: FoodItem[];
  onLog: (item: FoodItem) => void;
}

/** One-tap row of what you normally eat around now. */
export function Usuals({ items, onLog }: Props) {
  if (items.length === 0) return null;
  return (
    <section aria-label="Your usuals" className="mb-4">
      <h2 className="text-sm font-semibold mb-2 text-[var(--color-text-secondary)]">Your usuals</h2>
      <div className="flex gap-2 overflow-x-auto -mx-5 px-5 pb-1" style={{ scrollbarWidth: 'none' }}>
        {items.map(item => {
          const quantity = itemQuantity(item);
          return (
            <button
              key={item.name}
              type="button"
              onClick={() => onLog(item)}
              aria-label={`Log ${item.name}`}
              className="shrink-0 max-w-[200px] min-h-[52px] pl-3.5 pr-3 flex items-center gap-2.5 text-left rounded-2xl transition-kinetic active:scale-95 focus-ring"
              style={{ background: 'var(--color-surface-elevated)', border: '1px solid var(--color-border)' }}
            >
              <span className="min-w-0">
                <span className="block text-sm font-semibold truncate text-[var(--color-text)]">{item.name}</span>
                <span className="block text-xs tabular-nums text-[var(--color-text-muted)]">
                  {Math.round((item.protein || 0) * quantity)}g · {Math.round((item.calories || 0) * quantity)} kcal
                </span>
              </span>
              <Plus className="w-4 h-4 shrink-0" style={{ color: 'var(--color-gold-text)' }} aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </section>
  );
}
