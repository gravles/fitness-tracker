import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
    completeSet, elapsedMs, findPairs, loadActiveSession, newSession, parseTarget, planToExercises, resolveSet,
    sessionMinutes, storeActiveSession, summarize, togglePause, toPayload, type LastPerformance, type PlanExercise,
} from '../workout-session';

const T0 = new Date(2027, 0, 4, 11, 15).getTime();
const MIN = 60_000;
const plan: PlanExercise[] = [
    { name: 'Row warm-up', sets: 1, reps: '3 min', rest_seconds: 30, order: 1 },
    { name: 'Goblet Squat', sets: 2, reps: '10', rest_seconds: 45, notes: 'Start light. Pair with DB Bench: squat, bench, rest.', order: 2 },
    { name: 'DB Bench Press', sets: 2, reps: '8-12', rest_seconds: 60, order: 3 },
];
const start = (exercises = plan) => newSession({ title: 'Quick 25 A', exercises: planToExercises(exercises) }, T0);
const last = (...sets: [number, number][]): LastPerformance => ({ date: '2026-12-28', sets: sets.map(([weight, reps]) => ({ weight, reps })) });

describe('parseTarget', () => {
    it.each([
        ['8-12', null, 'reps', 8, 12],
        ['10', null, 'reps', 10, 10],
        ['10 each side', null, 'reps', 10, 10],
        ['3 min', null, 'min', 3, 3],
        ['Hold for 30 seconds each leg', null, 'sec', 30, 30],
        ['30', 'Seconds, not reps.', 'sec', 30, 30],
        ['AMRAP', null, 'reps', null, null],
        [undefined, null, 'reps', null, null],
    ])('%s (%s)', (raw, notes, unit, low, high) => {
        expect(parseTarget(raw, null, notes)).toMatchObject({ unit, low, high });
    });
});

describe('resolveSet: what is shown is what is saved', () => {
    const [, squat, bench] = start().exercises;
    it('suggests last weight and the fixed rep target', () => {
        expect(resolveSet(squat, 0, last([40, 12]))).toEqual({ weight: '40', reps: '10' });
    });
    it('uses last reps inside a range, else the low end', () => {
        expect(resolveSet(bench, 0, last([45, 11]))).toEqual({ weight: '45', reps: '11' });
        expect(resolveSet(bench, 0, null)).toEqual({ weight: '', reps: '8' });
    });
    it('follows a ramp, but carries a changed weight forward', () => {
        const ramp = last([135, 8], [155, 8]);
        const done = (weight: string) => ({ ...bench, sets: [{ ...bench.sets[0], weight, reps: '8', completed: true }, bench.sets[1]] });
        expect(resolveSet(done('135'), 1, ramp).weight).toBe('155');
        expect(resolveSet(done('145'), 1, ramp).weight).toBe('145');
    });
    it('leaves reps empty when nothing is known', () => {
        const [amrap] = planToExercises([{ name: 'Push-ups', sets: 1, reps: 'AMRAP' }]);
        expect(resolveSet(amrap, 0, null).reps).toBe('');
    });
});

describe('supersets and rest', () => {
    it('reads pairs from notes', () => expect(findPairs(start().exercises)).toEqual([-1, 2, 1]));
    it('alternates, resting only after both', () => {
        const v = { weight: '40', reps: '10' };
        let s = completeSet(start(), 0, 0, { weight: '', reps: '3' }, T0);
        expect([s.cursor, s.restTotal]).toEqual([1, 30]);
        s = completeSet(s, 1, 0, v, T0);
        expect([s.cursor, s.restEndsAt]).toEqual([2, null]);
        s = completeSet(s, 2, 0, v, T0);
        expect([s.cursor, s.restTotal]).toEqual([1, 60]);
        s = completeSet(s, 1, 1, v, T0);
        expect(s.cursor).toBe(2);
        s = completeSet(s, 2, 1, v, T0);
        expect(s.restEndsAt).toBeNull(); // finished
    });
});

describe('time', () => {
    it('counts real time and leaves out pauses', () => {
        const paused = togglePause(start(), T0 + 5 * MIN);
        expect(elapsedMs(paused, T0 + 20 * MIN)).toBe(5 * MIN);
        expect(elapsedMs(togglePause(paused, T0 + 20 * MIN), T0 + 25 * MIN)).toBe(10 * MIN);
    });
    it('ends a forgotten session at its last set', () => {
        const s = completeSet(start(), 0, 0, { weight: '', reps: '3' }, T0 + 20 * MIN);
        expect(sessionMinutes(s, T0 + 600 * MIN)).toBe(20);
        expect(sessionMinutes(s, T0 + 25 * MIN)).toBe(25);
    });
    it('keeps the length of a past workout being corrected', () => {
        expect(sessionMinutes(newSession({ title: 'Old', editing: { minutes: 42 } }), T0)).toBe(42);
    });
});

describe('toPayload', () => {
    it('saves only completed sets, with stable ids', () => {
        const s = completeSet(start(), 1, 0, { weight: '42,5', reps: '10' }, T0 + MIN);
        const payload = toPayload(s, { finished: true, bodyWeightLb: 212 }, T0 + 27 * MIN);
        expect(payload.sets).toEqual([expect.objectContaining({ id: s.exercises[1].sets[0].id, weight: 42.5, reps: 10, set_number: 1 })]);
        expect(payload.exercises).toHaveLength(1);
        expect(payload.workout).toMatchObject({ id: s.id, duration: 27, date: '2027-01-04' });
    });
});

describe('summarize', () => {
    it('notices progress and when to go heavier', () => {
        let s = completeSet(start(), 1, 0, { weight: '45', reps: '10' }, T0);
        s = completeSet(s, 1, 1, { weight: '45', reps: '10' }, T0);
        const { volume, exercises } = summarize(s, { 'Goblet Squat': last([40, 10], [40, 10]) });
        expect(volume).toBe(900);
        expect(exercises[0]).toMatchObject({ improved: true, note: 'Up 5 lb on last time. Every set hit 10: go heavier next time' });
    });
});

describe('storage', () => {
    beforeEach(() => {
        const store = new Map<string, string>();
        vi.stubGlobal('localStorage', {
            getItem: (k: string) => store.get(k) ?? null,
            setItem: (k: string, v: string) => store.set(k, v),
            removeItem: (k: string) => store.delete(k),
        });
    });
    it('round-trips and is referentially stable', () => {
        const s = newSession({ title: 'Now', exercises: planToExercises(plan) });
        storeActiveSession(s);
        expect(loadActiveSession()).toEqual(s);
        expect(loadActiveSession()).toBe(loadActiveSession());
        storeActiveSession(null);
        expect(loadActiveSession()).toBeNull();
    });
    it('brings a pre-rewrite draft along', () => {
        localStorage.setItem('workout_active_draft', JSON.stringify({
            liveWorkoutId: 'w1', title: 'Old', elapsedSeconds: 600, savedAt: T0,
            exercises: [{ name: 'Bench', sets: [{ weight: '45', reps: '10', completed: true }, { weight: '', reps: '8-12', completed: false }] }],
        }));
        const s = loadActiveSession()!;
        expect(s).toMatchObject({ v: 2, id: 'w1', startedAt: T0 - 600_000 });
        expect(s.exercises[0].target).toMatchObject({ low: 8, high: 12 });
        expect(s.exercises[0].sets.map(x => x.reps)).toEqual(['10', '']);
    });
    it('forgets a workout that was opened but never started', () => {
        storeActiveSession(newSession({ title: 'Peek' }, Date.now() - 3 * 60 * MIN));
        expect(loadActiveSession()).toBeNull();
        storeActiveSession(newSession({ title: 'Real', lastSetAt: Date.now() }, Date.now() - 3 * 60 * MIN));
        expect(loadActiveSession()).not.toBeNull();
    });
    it('survives a corrupt draft', () => {
        localStorage.setItem('workout_active_draft', '{oops');
        expect(loadActiveSession()).toBeNull();
    });
});
