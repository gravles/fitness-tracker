'use client';

import type { LucideIcon } from 'lucide-react';
import { haptics } from '@/lib/haptics';

interface Option<T extends string | number> {
  value: T;
  label: string;
  icon?: LucideIcon;
}

interface Props<T extends string | number> {
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
  'aria-label': string;
  /** 'tabs' switches sections; 'filter' narrows what is shown (range, unit) */
  kind?: 'tabs' | 'filter';
  className?: string;
}

/** The one segmented control: same look and 44px targets on every screen. */
export function SegmentedTabs<T extends string | number>({ options, value, onChange, 'aria-label': label, kind = 'tabs', className = '' }: Props<T>) {
  return (
    <div
      role={kind === 'tabs' ? 'tablist' : 'group'}
      aria-label={label}
      className={`flex rounded-full p-1 ${className}`}
      style={{ background: 'var(--color-bg-muted)', border: '1px solid var(--color-border-light)' }}
    >
      {options.map(({ value: v, label: text, icon: Icon }) => {
        const active = v === value;
        return (
          <button
            key={v}
            type="button"
            onClick={() => { haptics.tap(); onChange(v); }}
            {...(kind === 'tabs' ? { role: 'tab', 'aria-selected': active } : { 'aria-pressed': active })}
            className="flex-1 min-h-[44px] flex items-center justify-center gap-1.5 px-2 rounded-full text-sm font-semibold transition-kinetic focus-ring"
            style={active
              ? { background: 'var(--color-surface-elevated)', border: '1px solid var(--color-gold-border)', color: 'var(--color-gold-text)' }
              : { border: '1px solid transparent', color: 'var(--color-text-secondary)' }}
          >
            {Icon && <Icon className="w-4 h-4 max-[420px]:hidden" aria-hidden="true" />}
            {text}
          </button>
        );
      })}
    </div>
  );
}
