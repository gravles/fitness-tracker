'use client';

import { TrendingUp } from 'lucide-react';
import { Button } from '@/components/ui';
import { progress, sessionMinutes, summarize, type LastPerformance, type WorkoutSession } from '@/lib/workout-session';

interface Props {
    session: WorkoutSession;
    last: Record<string, LastPerformance | null>;
    queued: boolean;
    finishedAt: number;
    onClose: () => void;
}

/** What you did, what improved, and what to change next time. */
export function SessionSummary({ session, last, queued, finishedAt, onClose }: Props) {
    const { volume, exercises } = summarize(session, last);
    const stats = [
        { label: 'Minutes', value: String(sessionMinutes(session, finishedAt)) },
        { label: 'Sets', value: String(progress(session).done) },
        { label: 'Volume, lb', value: volume.toLocaleString() },
    ];
    return (
        <div className="flex-1 overflow-y-auto p-5 pt-12 pb-safe">
            <p className="text-sm font-semibold" style={{ color: 'var(--color-gold-text)' }}>{queued ? 'Saved on this phone, will sync when you’re online' : 'Workout saved'}</p>
            <h1 className="text-3xl font-extrabold text-[var(--color-text)] mt-1">{session.title}</h1>

            <dl className="grid grid-cols-3 gap-2 mt-6">
                {stats.map(s => (
                    <div key={s.label} className="rounded-2xl p-3" style={{ background: 'var(--color-surface-elevated)', border: '1px solid var(--color-border-light)' }}>
                        <dd className="text-2xl font-bold tabular-nums text-[var(--color-text)]" style={{ fontFamily: 'var(--font-display)' }}>{s.value}</dd>
                        <dt className="text-xs text-[var(--color-text-muted)]">{s.label}</dt>
                    </div>
                ))}
            </dl>

            <ul className="mt-6 space-y-4">
                {exercises.map((e, i) => (
                    <li key={i}>
                        <p className="font-semibold text-[var(--color-text)]">{e.name}</p>
                        <p className="text-sm text-[var(--color-text-muted)] tabular-nums">{e.sets}</p>
                        {e.note && (
                            <p className="text-sm font-medium flex items-start gap-1.5 mt-0.5" style={{ color: e.improved ? 'var(--chart-2)' : 'var(--color-gold-text)' }}>
                                {e.improved && <TrendingUp className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />}{e.note}
                            </p>
                        )}
                    </li>
                ))}
            </ul>

            <Button fullWidth className="mt-8" onClick={onClose}>Done</Button>
        </div>
    );
}
