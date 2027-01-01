'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { isToday } from 'date-fns';
import { useRouter } from 'next/navigation';
import { getUpcomingWorkouts, ScheduledWorkout } from '@/lib/schedule-api';
import { loadActiveSession, subscribeActiveSession } from '@/lib/workout-session';
import { haptics } from '@/lib/haptics';

/** The workout in progress on this phone, if any. */
export function useActiveSession() {
  return useSyncExternalStore(subscribeActiveSession, loadActiveSession, () => null);
}

/** Link that starts a scheduled workout (or its short version). */
export function sessionHref(workout: Pick<ScheduledWorkout, 'id' | 'template_id'>, short = false): string {
  const query = new URLSearchParams({ schedule: workout.id });
  if (workout.template_id) query.set('template', workout.template_id);
  if (short) query.set('short', '1');
  return `/workout/active/new?${query}`;
}

/** What to train next: the running session first, otherwise the next scheduled workout. */
export function useNextWorkout() {
  const router = useRouter();
  const session = useActiveSession();
  const [workout, setWorkout] = useState<ScheduledWorkout | null>(null);

  useEffect(() => {
    getUpcomingWorkouts(1)
      .then(data => setWorkout(data[0] ?? null))
      .catch(err => console.error('Error loading next workout:', err));
  }, []);

  const isForToday = !!workout && isToday(new Date(workout.scheduled_date + 'T00:00:00'));
  const hasShort = !!workout?.template?.fallback_exercises?.length && !workout.use_fallback;

  function go(href: string) {
    haptics.tap();
    router.push(href);
  }

  return {
    session,
    workout,
    isForToday,
    hasShort,
    resume: () => go('/workout/active/new'),
    start: (short = false) => go(workout ? sessionHref(workout, short) : '/workout/active/new'),
    startEmpty: () => go('/workout/active/new'),
    openSchedule: () => go('/schedule'),
  };
}
