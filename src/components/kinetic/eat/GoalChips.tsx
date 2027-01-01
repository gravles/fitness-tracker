'use client';

import { useLanguage } from '@/components/LanguageProvider';

export interface GoalChip {
  label: string;
  value: string;
  /** "of 180g", empty without a goal */
  target: string;
  /** "102g to go" / "Goal met" */
  status: string;
  /** 0..1 progress toward the goal */
  progress: number;
  accent: string;
  met: boolean;
}

export function buildGoalChips(opts: {
  protein: number;
  targetProtein: number;
  calories: number;
  targetCalories: number;
  movementMin: number;
  movementDone: boolean;
  labels: { protein: string; calories: string; movement: string };
}): GoalChip[] {
  const { protein, targetProtein, calories, targetCalories, movementMin, movementDone, labels } = opts;
  // Movement goal: an explicit completion flag or 30+ active minutes
  const movementProgress = movementDone ? 1 : Math.min(1, movementMin / 30);
  return [
    {
      label: labels.protein,
      value: `${Math.round(protein)}g`,
      target: targetProtein > 0 ? `/ ${targetProtein}g` : '',
      status: targetProtein <= 0 ? '' : protein >= targetProtein ? 'Goal met' : `${Math.ceil(targetProtein - protein)}g to go`,
      progress: targetProtein > 0 ? Math.min(1, protein / targetProtein) : 0,
      accent: 'var(--chart-1)',
      met: targetProtein > 0 && protein >= targetProtein,
    },
    {
      label: labels.calories,
      value: Math.round(calories).toLocaleString(),
      target: targetCalories > 0 ? `/ ${targetCalories.toLocaleString()}` : '',
      status: targetCalories <= 0 ? '' : calories > targetCalories
        ? `${Math.round(calories - targetCalories).toLocaleString()} over`
        : `${Math.round(targetCalories - calories).toLocaleString()} left`,
      progress: targetCalories > 0 ? Math.min(1, calories / targetCalories) : 0,
      accent: 'var(--chart-2)',
      met: targetCalories > 0 && calories >= targetCalories * 0.8,
    },
    {
      label: labels.movement,
      value: `${movementMin}`,
      target: '/ 30 min',
      status: movementProgress >= 1 ? 'Goal met' : `${30 - movementMin} min to go`,
      progress: movementProgress,
      accent: 'var(--color-gold)',
      met: movementProgress >= 1,
    },
  ];
}

/** Three goal chips — Protein / Calories / Movement — with what is left to go. */
export function GoalChips({ chips }: { chips: GoalChip[] }) {
  const { t } = useLanguage();

  return (
    <div className="flex gap-2" role="list" aria-label={t.dashboard.today}>
      {chips.map(chip => (
        <div
          key={chip.label}
          role="listitem"
          className="flex-1 min-w-0 px-3 py-2.5"
          style={{
            borderRadius: 14,
            background: `color-mix(in srgb, ${chip.accent} 8%, transparent)`,
            border: `1px solid color-mix(in srgb, ${chip.accent} 25%, transparent)`,
          }}
          aria-label={`${chip.label}: ${chip.value} ${chip.target.replace('/', 'of')}. ${chip.status}`}
        >
          <p
            className="text-xs font-semibold text-[var(--color-text-secondary)]"
          >
            {chip.label}
          </p>
          <p className="mt-0.5 whitespace-nowrap tabular-nums text-[var(--color-text)]">
            <span className="text-lg font-bold">{chip.value}</span>
            {chip.target && <span className="text-xs text-[var(--color-text-muted)]"> {chip.target}</span>}
          </p>
          <div
            className="mt-1 h-1 rounded-full overflow-hidden"
            style={{ background: 'var(--color-bg-muted)' }}
          >
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{ width: `${chip.progress * 100}%`, background: chip.accent }}
            />
          </div>
          {chip.status && <p className="mt-1.5 text-xs tabular-nums whitespace-nowrap text-[var(--color-text-secondary)]">{chip.status}</p>}
        </div>
      ))}
    </div>
  );
}
