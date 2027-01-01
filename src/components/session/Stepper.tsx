'use client';

import { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { haptics } from '@/lib/haptics';
import { toNumber } from '@/lib/workout-session';

interface Props {
    label: string;
    value: string;
    step: number;
    onChange: (value: string) => void;
    /** Shown when there is no value yet */
    emptyText?: string;
    decimal?: boolean;
}

/** Big −/+ with a number you can also type into. Sized for tired hands. */
export function Stepper({ label, value, step, onChange, emptyText = '0', decimal = false }: Props) {
    // While typing, the text is yours: clearing the field must not refill it
    const [draft, setDraft] = useState<string | null>(null);

    function nudge(by: number) {
        haptics.tap();
        setDraft(null);
        onChange(String(Math.max(0, Math.round((toNumber(value) + by) * 100) / 100)));
    }

    const button = 'shrink-0 w-14 h-16 flex items-center justify-center rounded-2xl active:scale-95 transition-transform focus-ring';
    const buttonStyle = { background: 'var(--color-bg-subtle)', border: '1px solid var(--color-border)', color: 'var(--color-text)' };

    return (
        <div role="group" aria-label={label} className="flex items-center gap-2">
            <button type="button" className={button} style={buttonStyle} onClick={() => nudge(-step)} aria-label={`${label}: ${step} less`}>
                <Minus className="w-6 h-6" aria-hidden="true" />
            </button>
            <label className="flex-1 min-w-0 text-center">
                <input
                    type="text"
                    inputMode={decimal ? 'decimal' : 'numeric'}
                    aria-label={label}
                    value={draft ?? value}
                    placeholder={emptyText}
                    onFocus={e => { setDraft(value); e.target.select(); }}
                    onChange={e => {
                        const next = e.target.value.replace(/[^\d.,]/g, '');
                        setDraft(next);
                        onChange(next);
                    }}
                    onBlur={() => setDraft(null)}
                    className="session-value w-full bg-transparent text-center font-bold tabular-nums outline-none text-[var(--color-text)] placeholder:text-[var(--color-text-muted)]"
                    style={{ fontFamily: 'var(--font-display)' }}
                />
                <span className="block text-xs font-semibold text-[var(--color-text-muted)]">{label}</span>
            </label>
            <button type="button" className={button} style={buttonStyle} onClick={() => nudge(step)} aria-label={`${label}: ${step} more`}>
                <Plus className="w-6 h-6" aria-hidden="true" />
            </button>
        </div>
    );
}
