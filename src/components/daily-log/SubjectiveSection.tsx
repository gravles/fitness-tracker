'use client';

import { Brain, Moon, Zap, Activity, AlertCircle } from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';

export interface Subjective {
    /** null = not answered; never saved as a real rating */
    sleep: number | null;
    energy: number | null;
    motivation: number | null;
    stress: number | null;
    note: string;
}

interface SubjectiveSectionProps {
    subjective: Subjective;
    setSubjective: (val: Subjective) => void;
}

export function SubjectiveSection({ subjective, setSubjective }: SubjectiveSectionProps) {
    const { t } = useLanguage();
    const metrics = [
        { key: 'sleep', label: t.subjective.metrics.sleep, icon: Moon },
        { key: 'energy', label: t.subjective.metrics.energy, icon: Zap },
        { key: 'motivation', label: t.subjective.metrics.motivation, icon: Activity },
        { key: 'stress', label: t.subjective.metrics.stress, icon: AlertCircle },
    ] as const;

    return (
        <section>
            <h3 className="text-base font-bold mb-4 flex items-center gap-2 text-[var(--color-text)]">
                <Brain className="w-5 h-5" style={{ color: 'var(--color-primary)' }} aria-hidden="true" /> {t.subjective.title}
            </h3>
            <div className="space-y-5">
                {metrics.map(({ key, label, icon: Icon }) => (
                    <div key={key} role="group" aria-label={label}>
                        <p className="text-sm font-medium text-[var(--color-text-secondary)] flex items-center gap-2 mb-2">
                            <Icon className="w-4 h-4" aria-hidden="true" /> {label}
                        </p>
                        <div className="flex gap-2">
                            {[1, 2, 3, 4, 5].map(n => {
                                const on = subjective[key] === n;
                                return (
                                    <button
                                        key={n}
                                        type="button"
                                        aria-pressed={on}
                                        onClick={() => setSubjective({ ...subjective, [key]: on ? null : n })}
                                        className="flex-1 tap-target rounded-xl text-sm font-bold tabular-nums border focus-ring"
                                        style={on
                                            ? { background: 'var(--color-primary-strong)', color: '#fff', borderColor: 'transparent' }
                                            : { background: 'var(--color-bg-subtle)', color: 'var(--color-text-secondary)', borderColor: 'var(--color-border)' }}
                                    >
                                        {n}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                ))}
                <div>
                    <label htmlFor="daily-note" className="text-sm font-medium text-[var(--color-text-secondary)] mb-2 block">{t.subjective.dailyNotes}</label>
                    <textarea
                        id="daily-note"
                        value={subjective.note}
                        onChange={e => setSubjective({ ...subjective, note: e.target.value })}
                        placeholder={t.subjective.notesPlaceholder}
                        className="w-full p-3 bg-[var(--color-bg-subtle)] text-[var(--color-text)] rounded-xl border border-[var(--color-border)] h-24 resize-none placeholder:text-[var(--color-text-muted)] focus-ring"
                    />
                </div>
            </div>
        </section>
    );
}
