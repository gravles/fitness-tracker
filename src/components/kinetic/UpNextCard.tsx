'use client';

import { format, isTomorrow } from 'date-fns';
import { useLanguage } from '@/components/LanguageProvider';
import { useNextWorkout } from '@/components/kinetic/useNextWorkout';
import { progress } from '@/lib/workout-session';

const primary = 'shrink-0 tap-target px-5 rounded-full text-sm font-bold text-white focus-ring transition-kinetic active:scale-95';
const secondary = 'shrink-0 tap-target px-4 rounded-full text-sm font-semibold focus-ring transition-kinetic active:scale-95';
const primaryStyle = { background: 'var(--color-primary-strong)' };
const secondaryStyle = { background: 'var(--color-bg-muted)', color: 'var(--color-text)' };

/** Resume the running workout, start today's, or see what's coming. */
export function UpNextCard({ onWorkoutTab = false }: { onWorkoutTab?: boolean }) {
  const { t } = useLanguage();
  const { session, workout, isForToday, hasShort, resume, start, startEmpty, openSchedule } = useNextWorkout();

  let label: string = t.dashboard.nextWorkout;
  let title: string = t.dashboard.noneScheduled;
  let detail: string | null = null;
  if (session) {
    const { done, total } = progress(session);
    label = session.pausedAt ? 'Workout paused' : 'Workout in progress';
    title = session.title;
    detail = `${done} of ${total} sets done`;
  } else if (workout) {
    const date = new Date(workout.scheduled_date + 'T00:00:00');
    label = isForToday ? "Today's workout" : t.dashboard.nextWorkout;
    title = workout.title;
    const time = workout.scheduled_time?.slice(0, 5);
    detail = isForToday ? time : `${isTomorrow(date) ? t.upcoming.tomorrow : format(date, 'EEE, MMM d')}${time ? ` · ${time}` : ''}`;
  }

  return (
    <section
      aria-label={label}
      className="px-4 py-3.5"
      style={{
        background: 'var(--color-surface-elevated)',
        border: `1px solid ${session ? 'var(--color-gold-border)' : 'var(--color-border-light)'}`,
        borderRadius: 'var(--radius-card)',
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold" style={{ color: session ? 'var(--color-gold-text)' : 'var(--color-primary)' }}>{label}</p>
          <p className="mt-0.5 font-bold text-[var(--color-text)] truncate" style={{ fontFamily: 'var(--font-display)' }}>{title}</p>
          {detail && <p className="text-sm text-[var(--color-text-muted)] tabular-nums">{detail}</p>}
        </div>
        {session ? (
          <button onClick={resume} className={primary} style={primaryStyle} aria-label={`Resume ${session.title}`}>Resume</button>
        ) : isForToday ? (
          <button onClick={() => start()} className={primary} style={primaryStyle} aria-label={`Start ${workout!.title}`}>Start</button>
        ) : onWorkoutTab ? (
          <button onClick={startEmpty} className={secondary} style={secondaryStyle}>Start empty</button>
        ) : (
          <button onClick={openSchedule} className={secondary} style={secondaryStyle}>{workout ? 'View' : 'Plan'}</button>
        )}
      </div>
      {!session && (isForToday ? hasShort : !!workout) && (
        <button onClick={() => start(isForToday)} className="mt-1 -mb-1.5 tap-target text-sm font-semibold text-[var(--color-primary)] focus-ring rounded-lg">
          {isForToday ? 'Short on time? Do the short version' : 'Do it today instead'}
        </button>
      )}
    </section>
  );
}
