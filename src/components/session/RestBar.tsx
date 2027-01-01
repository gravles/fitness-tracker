'use client';

import { useEffect, useRef } from 'react';
import { haptics } from '@/lib/haptics';

interface Props {
    endsAt: number;
    total: number;
    now: number;
    onAdjust: (seconds: number) => void;
    onDone: () => void;
}

/** Rest countdown. Works from the end time, so it stays right with the screen off. */
export function RestBar({ endsAt, total, now, onAdjust, onDone }: Props) {
    const left = Math.max(0, Math.ceil((endsAt - now) / 1000));
    const finished = useRef(false);

    useEffect(() => {
        if (left > 0) { finished.current = false; return; }
        if (finished.current) return;
        finished.current = true;
        haptics.success();
        onDone();
    }, [left, onDone]);

    const chip = 'tap-target px-3 rounded-xl text-sm font-semibold focus-ring text-[var(--color-text)]';
    const chipStyle = { background: 'var(--color-bg-muted)', border: '1px solid var(--color-border)' };
    return (
        <div className="flex items-center gap-2" role="timer" aria-label={`Rest, ${left} seconds left`}>
            <button type="button" className={chip} style={chipStyle} onClick={() => onAdjust(-15)} aria-label="15 seconds less rest">−15</button>
            <div className="flex-1 min-w-0">
                <div className="flex justify-between text-sm font-semibold mb-1">
                    <span style={{ color: 'var(--color-gold-text)' }}>Rest</span>
                    <span className="tabular-nums text-[var(--color-text)]">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>
                </div>
                <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--color-bg-muted)' }}>
                    <div className="h-full rounded-full" style={{ width: `${total ? Math.min(100, (left / total) * 100) : 0}%`, background: 'var(--color-gold)', transition: 'width 0.5s linear' }} />
                </div>
            </div>
            <button type="button" className={chip} style={chipStyle} onClick={() => onAdjust(15)} aria-label="15 seconds more rest">+15</button>
            <button type="button" className={chip} style={chipStyle} onClick={onDone}>Skip</button>
        </div>
    );
}
