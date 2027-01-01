/** Saves workout sessions. Every step can be repeated safely: ids come from the session. */
import { supabase } from './supabase';
import { getBodyMetricsHistory, getSettings, isOfflineError, syncMovement } from './api';
import { completeProgramSession, epley1RM, getAll1RMs, getProgramSession, saveExercise1RM } from './program-api';
import { markWorkoutCompleted } from './schedule-api';
import { MutationQueue } from './queue';
import { format, subDays } from 'date-fns';
import type { LastPerformance, PlanExercise, SessionPayload } from './workout-session';

async function requireUser(): Promise<string> {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error('Not authenticated');
    return session.user.id;
}

/** Write the sets done so far. Used after every set while the workout is running. */
export async function syncSession(payload: SessionPayload): Promise<void> {
    const userId = await requireUser();
    if (payload.editing) {
        const { error } = await supabase.from('workouts').update(payload.workout).eq('id', payload.workout.id).eq('user_id', userId);
        if (error) throw error;
    } else {
        const { error } = await supabase.from('workouts').upsert({ ...payload.workout, user_id: userId, source: 'manual' }, { onConflict: 'id' });
        if (error) throw error;
    }
    if (payload.exercises.length) {
        const { error } = await supabase.from('workout_exercises').upsert(payload.exercises, { onConflict: 'id' });
        if (error) throw error;
    }
    if (payload.sets.length) {
        const { error } = await supabase.from('workout_sets').upsert(payload.sets, { onConflict: 'id' });
        if (error) throw error;
    }
}

/** Drop rows for sets and exercises that were removed or un-ticked along the way. */
async function removeStale(payload: SessionPayload): Promise<void> {
    const keepEx = payload.exercises.map(e => e.id);
    let staleEx = supabase.from('workout_exercises').delete().eq('workout_id', payload.workout.id);
    if (keepEx.length) staleEx = staleEx.not('id', 'in', `(${keepEx.join(',')})`);
    const { error: exError } = await staleEx;
    if (exError) throw exError;
    if (!keepEx.length) return;
    let staleSets = supabase.from('workout_sets').delete().in('exercise_id', keepEx);
    if (payload.sets.length) staleSets = staleSets.not('id', 'in', `(${payload.sets.map(s => s.id).join(',')})`);
    const { error: setError } = await staleSets;
    if (setError) throw setError;
}

/** Save the finished workout and everything that follows from it. */
export async function finishSession(payload: SessionPayload): Promise<void> {
    await syncSession(payload);
    await removeStale(payload);

    if (payload.scheduleId) await markWorkoutCompleted(payload.scheduleId, payload.workout.id);

    // The day's total covers every workout on it, not just this one
    await syncMovement(payload.workout.date, {
        movement_type: payload.workout.activity_type,
        movement_intensity: payload.workout.intensity,
    });

    if (payload.programSessionId) await recordProgramResults(payload);
}

async function recordProgramResults(payload: SessionPayload): Promise<void> {
    const plan = await getProgramSession(payload.programSessionId!);
    if (!plan || plan.status === 'completed') return; // already recorded
    const strength = new Set((plan.exercises || []).filter(e => !('duration_min' in e)).map(e => e.name));
    for (const ex of payload.exercises.filter(e => strength.has(e.exercise_name))) {
        const best = payload.sets
            .filter(s => s.exercise_id === ex.id && s.weight > 0 && s.reps > 0)
            .map(s => ({ ...s, est: epley1RM(s.weight, s.reps) }))
            .sort((a, b) => b.est - a.est)[0];
        if (best) await saveExercise1RM(ex.exercise_name, best.est, best.weight, best.reps);
    }
    await completeProgramSession(payload.programSessionId!, payload.workout.id);
}

/** Finish now, or keep the whole workout on the phone and sync it later. */
export async function saveFinishedSession(payload: SessionPayload): Promise<{ queued: boolean }> {
    try {
        await finishSession(payload);
        return { queued: false };
    } catch (error) {
        if (!isOfflineError(error)) throw error;
        MutationQueue.enqueue('SAVE_SESSION', payload);
        return { queued: true };
    }
}

export interface LoadedPlan {
    title: string;
    exercises: PlanExercise[];
    shortExercises: PlanExercise[];
    notes: string | null;
    /** The coach already swapped this entry to the short version */
    useShort: boolean;
}

/** What to do today: a scheduled entry, or a template on its own. */
export async function loadPlan(ids: { scheduleId: string | null; templateId: string | null }): Promise<LoadedPlan | null> {
    await requireUser();
    let templateId = ids.templateId;
    let title: string | null = null;
    let notes: string | null = null;
    let useShort = false;
    if (ids.scheduleId) {
        const { data, error } = await supabase.from('scheduled_workouts').select('*').eq('id', ids.scheduleId).maybeSingle();
        if (error) throw error;
        if (data) {
            templateId = data.template_id ?? templateId;
            title = data.title;
            notes = data.notes;
            useShort = !!data.use_fallback;
        }
    }
    if (!templateId) return title ? { title, notes, useShort: false, exercises: [], shortExercises: [] } : null;
    const { data: template, error } = await supabase.from('workout_templates').select('*').eq('id', templateId).maybeSingle();
    if (error) throw error;
    if (!template) return null;
    supabase.rpc('increment_template_use', { template_id: templateId }).then(() => {}, () => {}); // usage count only
    const shortExercises = (template.fallback_exercises as PlanExercise[] | null) ?? [];
    return {
        title: title ?? template.name,
        notes,
        exercises: (template.exercises as PlanExercise[] | null) ?? [],
        shortExercises,
        useShort: useShort && shortExercises.length > 0,
    };
}

/** Most recent performance of each exercise, in one request. Skips the session being logged. */
export async function getLastPerformances(names: string[], excludeWorkoutId: string): Promise<Record<string, LastPerformance | null>> {
    const userId = await requireUser();
    const { data, error } = await supabase
        .from('workouts')
        .select('id, date, exercises:workout_exercises!inner(exercise_name, sets:workout_sets(set_number, weight, reps, completed))')
        .eq('user_id', userId)
        .neq('id', excludeWorkoutId)
        .order('date', { ascending: false })
        .limit(80);
    if (error) throw error;
    const found: Record<string, LastPerformance | null> = {};
    for (const name of names) {
        found[name] = null;
        for (const workout of data ?? []) {
            const match = workout.exercises.find(e => e.exercise_name.trim().toLowerCase() === name.trim().toLowerCase());
            const sets = (match?.sets ?? []).filter(s => s.completed).sort((a, b) => a.set_number - b.set_number);
            if (sets.length) { found[name] = { date: workout.date, sets }; break; }
        }
    }
    return found;
}

/** Latest weigh-in, for the calorie estimate. Falls back to the goal weight. */
export async function getBodyWeightLb(): Promise<number | null> {
    const today = new Date();
    const history = await getBodyMetricsHistory(format(subDays(today, 120), 'yyyy-MM-dd'), format(today, 'yyyy-MM-dd'));
    const latest = history.findLast(m => m.weight)?.weight;
    return latest ?? (await getSettings())?.target_weight ?? null;
}

export { getProgramSession, getAll1RMs };
