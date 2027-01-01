/**
 * The live workout session: one plain object that is the single source of truth.
 *
 * - It is stored on the phone after every change, so leaving the screen, a
 *   refresh or a dead battery loses nothing.
 * - Time comes from timestamps, never from counting ticks, because phones
 *   suspend timers when the screen is off.
 * - Ids are created here, so saving the same session twice is harmless.
 */
import { format } from 'date-fns';

export interface SessionSet {
    id: string;
    /** Text as typed; empty means "use the suggested value" */
    weight: string;
    reps: string;
    completed: boolean;
}

export type SetUnit = 'reps' | 'sec' | 'min';

export interface ExerciseTarget {
    /** As the plan wrote it: "8-12", "3 min", "AMRAP" */
    label: string;
    unit: SetUnit;
    low: number | null;
    high: number | null;
    rest: number | null;
    notes: string | null;
}

export interface SessionExercise {
    id: string;
    name: string;
    sets: SessionSet[];
    target: ExerciseTarget | null;
}

export interface WorkoutSession {
    v: 2;
    /** The workouts row id */
    id: string;
    date: string;
    title: string;
    exercises: SessionExercise[];
    startedAt: number;
    pausedAt: number | null;
    pausedMs: number;
    lastSetAt: number | null;
    restEndsAt: number | null;
    restTotal: number;
    /** Exercise the user is on */
    cursor: number;
    templateId: string | null;
    scheduleId: string | null;
    programSessionId: string | null;
    shortVersion: boolean;
    /** Set when correcting a past workout: its length is kept, no clock runs */
    editing: { minutes: number } | null;
}

export interface PlanExercise {
    name?: string;
    exercise_name?: string;
    sets?: number;
    target_sets?: number;
    reps?: string | number;
    target_reps?: string;
    rest_seconds?: number | null;
    notes?: string | null;
    order?: number;
}

export interface LastPerformance {
    date: string;
    sets: { weight: number | null; reps: number | null }[];
}

export const DEFAULT_REST_SECONDS = 90;
const newId = () => crypto.randomUUID();

// ── Building a session ───────────────────────────────────────────────────────

/** Turn a plan's free-text rep target into something the logger can prefill. */
export function parseTarget(raw: string | number | null | undefined, rest?: number | null, notes?: string | null): ExerciseTarget {
    const label = String(raw ?? '').trim();
    const numbers = (label.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
    let unit: SetUnit = 'reps';
    if (/\bmin(ute)?s?\b/i.test(label)) unit = 'min';
    else if (/\bsec(ond)?s?\b|\d\s*s\b/i.test(label) || /seconds,? not reps|\bseconds\b/i.test(notes ?? '')) unit = 'sec';
    const isRange = /\d\s*[-–—]\s*\d/.test(label);
    return {
        label,
        unit,
        low: numbers[0] ?? null,
        high: isRange ? numbers[1] : numbers[0] ?? null,
        rest: rest ?? null,
        notes: notes?.trim() || null,
    };
}

export function emptySet(): SessionSet {
    return { id: newId(), weight: '', reps: '', completed: false };
}

export function planToExercises(plan: PlanExercise[]): SessionExercise[] {
    return [...plan]
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
        .map(e => ({
            id: newId(),
            name: e.name ?? e.exercise_name ?? 'Exercise',
            sets: Array.from({ length: Math.max(1, Number(e.sets ?? e.target_sets ?? 3) || 3) }, emptySet),
            target: parseTarget(e.reps ?? e.target_reps, e.rest_seconds, e.notes),
        }));
}

export function newSession(init: Partial<WorkoutSession> & { title: string }, now = Date.now()): WorkoutSession {
    return {
        v: 2,
        id: newId(),
        date: format(new Date(now), 'yyyy-MM-dd'),
        exercises: [],
        startedAt: now,
        pausedAt: null,
        pausedMs: 0,
        lastSetAt: null,
        restEndsAt: null,
        restTotal: 0,
        cursor: 0,
        templateId: null,
        scheduleId: null,
        programSessionId: null,
        shortVersion: false,
        editing: null,
        ...init,
    };
}

// ── Time ─────────────────────────────────────────────────────────────────────

export function elapsedMs(s: WorkoutSession, now = Date.now()): number {
    if (s.editing) return s.editing.minutes * 60_000;
    return Math.max(0, (s.pausedAt ?? now) - s.startedAt - s.pausedMs);
}

/** A gap this long after the last set means the phone was put away, not a long rest. */
const ABANDONED_MS = 60 * 60_000;

/** Length to record. A session finished hours later ends at its last set. */
export function sessionMinutes(s: WorkoutSession, now = Date.now()): number {
    if (s.editing) return s.editing.minutes;
    const end = s.lastSetAt && now - s.lastSetAt > ABANDONED_MS ? s.lastSetAt : now;
    return Math.max(1, Math.round(elapsedMs(s, end) / 60_000));
}

export function togglePause(s: WorkoutSession, now = Date.now()): WorkoutSession {
    return s.pausedAt
        ? { ...s, pausedMs: s.pausedMs + (now - s.pausedAt), pausedAt: null }
        : { ...s, pausedAt: now, restEndsAt: null };
}

// ── Values ───────────────────────────────────────────────────────────────────

const text = (n: number | null | undefined) => (n == null ? '' : String(n));

/**
 * What a set will save if logged right now: what was typed, else a suggestion.
 * The screen shows exactly these values, so nothing is ever saved unseen.
 */
export function resolveSet(ex: SessionExercise, index: number, last?: LastPerformance | null): { weight: string; reps: string } {
    const set = ex.sets[index];
    const previous = last?.sets ?? [];
    const lastSame = previous[index] ?? previous[previous.length - 1];

    let weight = set.weight;
    if (!weight) {
        const doneIndex = ex.sets.findLastIndex((s, i) => i < index && s.completed);
        const done = doneIndex >= 0 ? ex.sets[doneIndex] : null;
        // Following last time's ramp (135, 155, 185)? Keep following it.
        // Lifting something different today? Carry today's weight forward.
        const onScript = done && previous[doneIndex] && Number(previous[doneIndex].weight ?? 0) === Number(done.weight || 0);
        weight = done && !(onScript && previous[index]) ? done.weight : text(lastSame?.weight);
    }

    let reps = set.reps;
    if (!reps) {
        const t = ex.target;
        const fixed = t?.low != null && t.low === t.high;
        reps = fixed ? text(t.low) : text(lastSame?.reps ?? t?.low);
    }
    return { weight, reps };
}

export function toNumber(value: string): number {
    const parsed = parseFloat(value.replace(',', '.'));
    return Number.isFinite(parsed) ? parsed : 0;
}

/** "45 lb × 10", "3 min", "Bodyweight × 12" */
export function describeSet(ex: SessionExercise, values: { weight: string; reps: string }): string {
    const unit = ex.target?.unit ?? 'reps';
    const weight = toNumber(values.weight);
    if (unit !== 'reps') return `${weight ? `${weight} lb · ` : ''}${values.reps || '?'} ${unit}`;
    return `${weight ? `${weight} lb` : 'Bodyweight'} × ${values.reps || '?'}`;
}

// ── Supersets ────────────────────────────────────────────────────────────────

const ALIASES: Record<string, string> = { kb: 'kettlebell', bb: 'barbell', dumbbell: 'db' };
const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean)
    .map(w => (w.length > 3 ? w.replace(/(?<!s)s$/, '').replace(/^lunge.*$/, 'lunge') : w))
    .map(w => ALIASES[w] ?? w);

/** Reads "Pair with DB Bench" from the coach's notes. Returns each exercise's partner, or -1. */
export function findPairs(exercises: SessionExercise[]): number[] {
    const partner = exercises.map(() => -1);
    exercises.forEach((ex, i) => {
        if (partner[i] !== -1) return;
        const wanted = /\b(?:pair(?:ed)?|superset)\s+with\s+([^.:;,\n]+)/i.exec(ex.target?.notes ?? '')?.[1];
        if (!wanted) return;
        const need = words(wanted);
        const j = exercises.findIndex((other, k) => k !== i && partner[k] === -1 && need.every(w => words(other.name).includes(w)));
        if (j !== -1) { partner[i] = j; partner[j] = i; }
    });
    return partner;
}

const doneCount = (ex: SessionExercise) => ex.sets.filter(s => s.completed).length;
const isOpen = (ex: SessionExercise | undefined) => !!ex && ex.sets.some(s => !s.completed);

/** Where to go after a set: alternate within a pair, then the next unfinished exercise. */
export function nextExercise(s: WorkoutSession): number {
    const pair = findPairs(s.exercises)[s.cursor];
    if (pair >= 0) {
        const here = s.exercises[s.cursor];
        const there = s.exercises[pair];
        if (isOpen(there) && (doneCount(there) < doneCount(here) || !isOpen(here))) return pair;
        if (isOpen(there) && doneCount(there) === doneCount(here) && pair < s.cursor) return pair;
    }
    if (isOpen(s.exercises[s.cursor])) return s.cursor;
    const after = s.exercises.findIndex((e, i) => i > s.cursor && isOpen(e));
    if (after !== -1) return after;
    const any = s.exercises.findIndex(isOpen);
    return any === -1 ? s.cursor : any;
}

// ── Changes ──────────────────────────────────────────────────────────────────

export function patchSet(s: WorkoutSession, ex: number, set: number, patch: Partial<SessionSet>): WorkoutSession {
    return {
        ...s,
        exercises: s.exercises.map((e, i) => i !== ex ? e : { ...e, sets: e.sets.map((x, j) => (j === set ? { ...x, ...patch } : x)) }),
    };
}

/** Log a set: store its values, start the right rest, move to what's next. */
export function completeSet(s: WorkoutSession, ex: number, set: number, values: { weight: string; reps: string }, now = Date.now()): WorkoutSession {
    const done = patchSet({ ...s, cursor: ex }, ex, set, { weight: values.weight || '0', reps: values.reps || '0', completed: true });
    const next = nextExercise(done);
    const finished = !done.exercises.some(isOpen);
    const partner = findPairs(done.exercises)[ex];
    // Halfway through a superset round you go straight to the other exercise
    const straightOn = partner >= 0 && next === partner && doneCount(done.exercises[partner]) < doneCount(done.exercises[ex]);
    const rest = finished || straightOn || s.editing ? 0 : done.exercises[ex].target?.rest ?? DEFAULT_REST_SECONDS;
    const resumed = s.pausedAt ? togglePause(done, now) : done;
    return { ...resumed, cursor: next, lastSetAt: now, restEndsAt: rest ? now + rest * 1000 : null, restTotal: rest };
}

export function addSet(s: WorkoutSession, ex: number): WorkoutSession {
    return { ...s, cursor: ex, exercises: s.exercises.map((e, i) => (i === ex ? { ...e, sets: [...e.sets, emptySet()] } : e)) };
}

export function removeSet(s: WorkoutSession, ex: number, set: number): WorkoutSession {
    if (s.exercises[ex].sets.length === 1) return removeExercise(s, ex);
    return { ...s, exercises: s.exercises.map((e, i) => (i === ex ? { ...e, sets: e.sets.filter((_, j) => j !== set) } : e)) };
}

export function addExercise(s: WorkoutSession, name: string): WorkoutSession {
    return { ...s, cursor: s.exercises.length, exercises: [...s.exercises, { id: newId(), name, sets: [emptySet()], target: null }] };
}

export function removeExercise(s: WorkoutSession, ex: number): WorkoutSession {
    const exercises = s.exercises.filter((_, i) => i !== ex);
    const cursor = Math.min(ex < s.cursor ? s.cursor - 1 : s.cursor, Math.max(0, exercises.length - 1));
    return { ...s, exercises, cursor };
}

export function progress(s: WorkoutSession): { done: number; total: number } {
    return {
        done: s.exercises.reduce((n, e) => n + doneCount(e), 0),
        total: s.exercises.reduce((n, e) => n + e.sets.length, 0),
    };
}

// ── Saving ───────────────────────────────────────────────────────────────────

export interface SessionPayload {
    workout: {
        id: string;
        date: string;
        activity_type: string;
        duration: number;
        intensity: 'Moderate';
        calories?: number;
        notes: string;
    };
    exercises: { id: string; workout_id: string; exercise_name: string; order_index: number }[];
    sets: { id: string; exercise_id: string; set_number: number; weight: number; reps: number; completed: true }[];
    scheduleId: string | null;
    programSessionId: string | null;
    editing: boolean;
}

export const IN_PROGRESS_NOTE = 'In progress…';

/** Only completed sets are saved. */
export function toPayload(s: WorkoutSession, opts: { finished: boolean; bodyWeightLb?: number | null }, now = Date.now()): SessionPayload {
    const minutes = sessionMinutes(s, now);
    const calories = opts.bodyWeightLb ? Math.round(5 * opts.bodyWeightLb * 0.453592 * (minutes / 60)) : undefined;
    const performed = s.exercises
        .map(e => ({ ...e, sets: e.sets.filter(x => x.completed) }))
        .filter(e => e.sets.length > 0);
    const detail = performed
        .map(e => `${e.name}: ${e.sets.map(x => describeSet(e, x)).join(' | ')}`)
        .join('\n');
    return {
        workout: {
            id: s.id,
            date: s.date,
            activity_type: s.title.trim() || 'Workout',
            duration: minutes,
            intensity: 'Moderate',
            ...(calories && !s.editing ? { calories } : {}),
            notes: opts.finished ? `Detailed Log:\n${detail}` : IN_PROGRESS_NOTE,
        },
        exercises: performed.map((e, i) => ({ id: e.id, workout_id: s.id, exercise_name: e.name, order_index: i })),
        sets: performed.flatMap(e => e.sets.map((x, i) => ({
            id: x.id,
            exercise_id: e.id,
            set_number: i + 1,
            weight: toNumber(x.weight),
            reps: Math.round(toNumber(x.reps)),
            completed: true as const,
        }))),
        scheduleId: s.scheduleId,
        programSessionId: s.programSessionId,
        editing: !!s.editing,
    };
}

// ── Summary ──────────────────────────────────────────────────────────────────

export interface ExerciseSummary {
    name: string;
    sets: string;
    /** What changed against last time, or what to do next time */
    note: string | null;
    improved: boolean;
}

export function summarize(s: WorkoutSession, last: Record<string, LastPerformance | null>): { volume: number; exercises: ExerciseSummary[] } {
    let volume = 0;
    const exercises = s.exercises.flatMap((e): ExerciseSummary[] => {
        const sets = e.sets.filter(x => x.completed);
        if (!sets.length) return [];
        const timed = (e.target?.unit ?? 'reps') !== 'reps';
        const load = (w: number, r: number) => (timed ? 0 : w * r);
        const today = sets.reduce((n, x) => n + load(toNumber(x.weight), toNumber(x.reps)), 0);
        volume += today;
        const previous = last[e.name]?.sets ?? [];
        const before = previous.reduce((n, x) => n + load(x.weight ?? 0, x.reps ?? 0), 0);
        const topToday = Math.max(...sets.map(x => toNumber(x.weight)));
        const topBefore = Math.max(0, ...previous.map(x => x.weight ?? 0));
        const high = e.target?.high;
        const toppedOut = !timed && high != null && topToday > 0 && sets.length === e.sets.length && sets.every(x => toNumber(x.reps) >= high);

        let note: string | null = null;
        let improved = false;
        if (previous.length && topToday > topBefore && topBefore > 0) { improved = true; note = `Up ${+(topToday - topBefore).toFixed(1)} lb on last time`; }
        else if (previous.length && before > 0 && today > before) { improved = true; note = `${Math.round((today / before - 1) * 100) || 1}% more volume than last time`; }
        if (toppedOut) note = `${note ? `${note}. ` : ''}Every set hit ${high}: go heavier next time`;
        return [{ name: e.name, sets: sets.map(x => describeSet(e, x)).join(', '), note, improved }];
    });
    return { volume: Math.round(volume), exercises };
}

// ── Storage ──────────────────────────────────────────────────────────────────

const KEY = 'workout_active_draft';
const EVENT = 'kinetic-session';

interface LegacyDraft {
    workoutId?: string;
    liveWorkoutId?: string | null;
    title?: string;
    exercises?: { name: string; sets: { weight: string; reps: string; completed: boolean }[] }[];
    elapsedSeconds?: number;
    savedAt?: number;
}

/** Sessions started before the 2027 rewrite stored a tick count and no ids. */
function migrate(old: LegacyDraft): WorkoutSession | null {
    if (!old.exercises?.some(e => e.sets.some(s => s.completed)) || !old.savedAt) return null;
    const startedAt = old.savedAt - (old.elapsedSeconds ?? 0) * 1000;
    return newSession({
        ...(old.liveWorkoutId ? { id: old.liveWorkoutId } : {}),
        title: old.title ?? 'Workout',
        date: format(new Date(startedAt), 'yyyy-MM-dd'),
        startedAt,
        lastSetAt: old.savedAt,
        exercises: old.exercises.map(e => {
            const target = e.sets.find(s => !/^\d*\.?\d*$/.test(s.reps))?.reps;
            return {
                id: newId(),
                name: e.name,
                target: target ? parseTarget(target) : null,
                sets: e.sets.map(s => ({ id: newId(), weight: s.weight, reps: /^\d*\.?\d*$/.test(s.reps) ? s.reps : s.completed ? String(parseFloat(s.reps) || 0) : '', completed: s.completed })),
            };
        }),
    });
}

let cache: { raw: string | null; session: WorkoutSession | null } = { raw: null, session: null };

/** Opened, never started: after this long it was only a look at the plan. */
const PEEK_MS = 2 * 60 * 60_000;

/** The workout in progress on this phone, if any. Stable identity between changes. */
export function loadActiveSession(): WorkoutSession | null {
    if (typeof window === 'undefined') return null;
    const raw = localStorage.getItem(KEY);
    if (raw !== cache.raw) cache = { raw, session: parseStored(raw) };
    const { session } = cache;
    return session && !session.lastSetAt && Date.now() - session.startedAt > PEEK_MS ? null : session;
}

function parseStored(raw: string | null): WorkoutSession | null {
    let session: WorkoutSession | null = null;
    try {
        const parsed = raw ? JSON.parse(raw) : null;
        session = !parsed ? null : parsed.v === 2 ? parsed : migrate(parsed);
    } catch { /* unreadable draft */ }
    return session;
}

export function storeActiveSession(session: WorkoutSession | null) {
    if (session) localStorage.setItem(KEY, JSON.stringify(session));
    else localStorage.removeItem(KEY);
    window.dispatchEvent(new Event(EVENT));
}

export function subscribeActiveSession(onChange: () => void) {
    window.addEventListener(EVENT, onChange);
    window.addEventListener('storage', onChange);
    return () => {
        window.removeEventListener(EVENT, onChange);
        window.removeEventListener('storage', onChange);
    };
}
