'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Check, ChevronDown, CloudOff, History, Link2, Loader2, Pause, Play, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { haptics } from '@/lib/haptics';
import { deleteWorkout, isOfflineError, syncMovement } from '@/lib/api';
import { checkAndAwardBadges } from '@/lib/badges';
import { getWorkoutDetails } from '@/lib/workout-api';
import { pctToWeight } from '@/lib/program-api';
import { ExerciseHistoryModal } from '@/components/ExerciseHistoryModal';
import { ExercisePicker } from '@/components/ExercisePicker';
import { RestBar } from '@/components/session/RestBar';
import { SessionSummary } from '@/components/session/SessionSummary';
import { Stepper } from '@/components/session/Stepper';
import { WorkoutSpotter } from '@/components/WorkoutSpotter';
import { Button, LoadError, Modal } from '@/components/ui';
import {
    addExercise, addSet, completeSet, describeSet, elapsedMs, findPairs, loadActiveSession, newSession, patchSet,
    planToExercises, progress, removeExercise, removeSet, resolveSet, storeActiveSession, togglePause, toPayload,
    type LastPerformance, type WorkoutSession,
} from '@/lib/workout-session';
import {
    getAll1RMs, getBodyWeightLb, getLastPerformances, getProgramSession, loadPlan, saveFinishedSession, syncSession,
} from '@/lib/workout-session-api';

type Sheet = 'finish' | 'discard' | 'picker' | null;
type SaveState = 'idle' | 'saving' | 'saved' | 'phone';

interface Request { workoutId: string; templateId: string | null; scheduleId: string | null; programSessionId: string | null; short: boolean }

/** Is the stored session the one this link asks for? A bare link always means "resume". */
function isSameWorkout(s: WorkoutSession, r: Request): boolean {
    if (r.scheduleId) return s.scheduleId === r.scheduleId;
    if (r.programSessionId) return s.programSessionId === r.programSessionId;
    if (r.templateId) return s.templateId === r.templateId;
    return true;
}

async function startSession(r: Request): Promise<WorkoutSession> {
    if (r.workoutId !== 'new') {
        const w = await getWorkoutDetails(r.workoutId);
        return newSession({
            id: w.id,
            title: w.activity_type,
            date: w.date,
            editing: { minutes: w.duration ?? 0 },
            exercises: (w.exercises ?? []).map((e: { id: string; exercise_name: string; sets?: { id: string; weight: number | null; reps: number | null; completed: boolean }[] }) => ({
                id: e.id,
                name: e.exercise_name,
                target: null,
                sets: (e.sets ?? []).map(s => ({ id: s.id, weight: String(s.weight ?? ''), reps: String(s.reps ?? ''), completed: s.completed })),
            })),
        });
    }
    if (r.programSessionId) {
        const plan = await getProgramSession(r.programSessionId);
        if (!plan) throw new Error('That program session no longer exists');
        const maxes = await getAll1RMs();
        const exercises = planToExercises((plan.exercises || []).map((e, order) => 'duration_min' in e
            ? { name: e.name, sets: 1, reps: `${e.duration_min} min`, notes: e.zone ? `Zone ${e.zone}` : null, order }
            : { name: e.name, sets: e.sets, reps: e.reps, order }));
        plan.exercises.forEach((e, i) => {
            const max = 'load_pct' in e && e.load_pct ? maxes[e.name] : null;
            if (max && 'load_pct' in e) exercises[i].sets.forEach(s => { s.weight = String(pctToWeight(max, e.load_pct as number)); });
        });
        return newSession({ title: `Wk ${plan.week_number} · ${plan.day_label}`, programSessionId: r.programSessionId, exercises });
    }
    const plan = r.templateId || r.scheduleId ? await loadPlan(r) : null;
    const short = !!plan && (r.short || plan.useShort) && plan.shortExercises.length > 0;
    return newSession({
        title: plan?.title ?? 'Workout',
        templateId: r.templateId,
        scheduleId: r.scheduleId,
        shortVersion: short,
        exercises: plan ? planToExercises(short ? plan.shortExercises : plan.exercises) : [],
    });
}

function clock(ms: number): string {
    const s = Math.floor(ms / 1000);
    const h = Math.floor(s / 3600);
    const rest = `${String(Math.floor(s / 60) % 60).padStart(h ? 2 : 1, '0')}:${String(s % 60).padStart(2, '0')}`;
    return h ? `${h}:${rest}` : rest;
}

export default function ActiveWorkoutPage() {
    const router = useRouter();
    const params = useParams<{ id: string }>();
    const search = useSearchParams();
    const request = useMemo<Request>(() => ({
        workoutId: params.id,
        templateId: search.get('template'),
        scheduleId: search.get('schedule'),
        programSessionId: search.get('programSession'),
        short: search.get('short') === '1',
    }), [params.id, search]);

    const [session, setSession] = useState<WorkoutSession | null>(null);
    const [conflict, setConflict] = useState<WorkoutSession | null>(null);
    const [loadFailed, setLoadFailed] = useState(false);
    const [last, setLast] = useState<Record<string, LastPerformance | null>>({});
    const [bodyWeight, setBodyWeight] = useState<number | null>(null);
    const [picked, setPicked] = useState<number | null>(null); // a set chosen by hand
    const [sheet, setSheet] = useState<Sheet>(null);
    const [historyFor, setHistoryFor] = useState<string | null>(null);
    const [saveState, setSaveState] = useState<SaveState>('idle');
    const [finishing, setFinishing] = useState(false);
    const [summary, setSummary] = useState<{ session: WorkoutSession; queued: boolean; at: number } | null>(null);
    const [now, setNow] = useState(() => Date.now());

    // ── Start or resume ──────────────────────────────────────────────────────
    const begin = useCallback(async () => {
        setLoadFailed(false);
        try {
            const fresh = await startSession(request);
            setSession(fresh);
            if (!fresh.editing) storeActiveSession(fresh);
        } catch (e) {
            console.error('Failed to open workout', e);
            setLoadFailed(true);
        }
    }, [request]);

    const opened = useRef(false);
    useEffect(() => {
        if (opened.current) return;
        opened.current = true;
        const stored = loadActiveSession();
        // The running workout also shows up in today's list; opening it there resumes it
        const active = request.workoutId === 'new' || stored?.id === request.workoutId ? stored : null;
        if (active && isSameWorkout(active, request)) setSession(active);
        else if (active && progress(active).done > 0) setConflict(active);
        else begin();
    }, [request, begin]);

    // ── Clock: re-render each second and the moment the screen comes back ─────
    const running = !!session && !session.editing && !summary;
    useEffect(() => {
        if (!running) return;
        const tick = () => setNow(Date.now());
        const timer = setInterval(tick, 1000);
        document.addEventListener('visibilitychange', tick);
        return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick); };
    }, [running]);

    // Keep the screen on between sets
    useEffect(() => {
        if (!running || !('wakeLock' in navigator)) return;
        let lock: WakeLockSentinel | null = null;
        let closed = false;
        const acquire = () => {
            if (document.visibilityState !== 'visible') return;
            navigator.wakeLock.request('screen').then(l => { if (closed) l.release(); else lock = l; }, () => {});
        };
        acquire();
        document.addEventListener('visibilitychange', acquire);
        return () => { closed = true; document.removeEventListener('visibilitychange', acquire); lock?.release(); };
    }, [running]);

    // ── Last time's numbers ──────────────────────────────────────────────────
    const names = session ? [...new Set(session.exercises.map(e => e.name))].join('\n') : '';
    const sessionId = session?.id;
    useEffect(() => {
        if (!names || !sessionId) return;
        getLastPerformances(names.split('\n'), sessionId).then(setLast, e => console.error('No history available', e));
    }, [names, sessionId]);
    useEffect(() => { getBodyWeightLb().then(setBodyWeight, () => {}); }, []);

    // ── Saving: one request at a time, always the newest state ────────────────
    const savingRef = useRef<Promise<void> | null>(null);
    const waitingRef = useRef<WorkoutSession | null>(null);
    const save = useCallback((next: WorkoutSession) => {
        waitingRef.current = next;
        if (savingRef.current) return;
        setSaveState('saving');
        savingRef.current = (async () => {
          try {
            while (waitingRef.current) {
                const current = waitingRef.current;
                waitingRef.current = null;
                await syncSession(toPayload(current, { finished: false, bodyWeightLb: bodyWeight }));
            }
            setSaveState('saved');
          } catch (e) {
            // Nothing is lost: the phone has it, and finishing sends everything again
            if (!isOfflineError(e)) console.error('Set autosave failed', e);
            setSaveState('phone');
          } finally {
            savingRef.current = null;
          }
        })();
    }, [bodyWeight]);

    /** Stop autosaving and wait for the request in flight, so it can't land after Finish or Discard. */
    async function settleSaves() {
        waitingRef.current = null;
        await savingRef.current;
    }

    const update = useCallback((next: WorkoutSession, sync = false) => {
        setSession(next);
        if (next.editing) return; // corrections to past workouts save on Finish
        storeActiveSession(next);
        if (sync) save(next);
    }, [save]);

    const endRest = useCallback(() => {
        setSession(s => {
            if (!s?.restEndsAt) return s;
            const next = { ...s, restEndsAt: null };
            storeActiveSession(next);
            return next;
        });
    }, []);

    async function finish() {
        if (!session || finishing) return;
        setFinishing(true);
        const at = Date.now();
        try {
            await settleSaves();
            const { queued } = await saveFinishedSession(toPayload(session, { finished: true, bodyWeightLb: bodyWeight }, at));
            if (!session.editing) storeActiveSession(null);
            haptics.success();
            setSheet(null);
            if (session.editing) {
                toast.success('Workout updated');
                // Not history.back(): a direct link has nothing to go back to
                router.push('/schedule');
            } else {
                setSummary({ session, queued, at });
            }
        } catch (e) {
            console.error(e);
            haptics.error();
            toast.error("Couldn't finish yet. Everything is still saved on this phone, so try again.");
        } finally {
            setFinishing(false);
        }
    }

    async function discard() {
        if (!session) return;
        try {
            await settleSaves();
            if (session.editing || saveState !== 'idle') await deleteWorkout(session.id);
            if (session.editing) await syncMovement(session.date).catch(e => console.error('Movement total not updated', e));
            else storeActiveSession(null);
            router.push('/schedule');
        } catch (e) {
            console.error(e);
            toast.error("Couldn't delete it. Check your connection and try again.");
        }
    }

    // ── Screens before and after the workout ─────────────────────────────────
    const frame = 'fixed inset-0 z-[60] mx-auto max-w-2xl flex flex-col';
    const background = { background: 'var(--color-bg)' };

    if (summary) return (
        <main className={frame} style={background}>
            <SessionSummary session={summary.session} last={last} queued={summary.queued} finishedAt={summary.at} onClose={() => { if (!summary.queued) checkAndAwardBadges(); router.push('/'); }} />
        </main>
    );
    if (conflict) return (
        <main className={`${frame} justify-center p-6`} style={background}>
            <h1 className="text-2xl font-bold text-[var(--color-text)]">You have a workout in progress</h1>
            <p className="mt-2 text-[var(--color-text-secondary)]">{conflict.title}, {progress(conflict).done} of {progress(conflict).total} sets done.</p>
            <div className="mt-6 space-y-3">
                <Button fullWidth onClick={() => { setSession(conflict); setConflict(null); }}>Resume {conflict.title}</Button>
                <Button
                    fullWidth
                    variant="ghost"
                    onClick={async () => {
                        try {
                            await saveFinishedSession(toPayload(conflict, { finished: true, bodyWeightLb: bodyWeight }));
                            setConflict(null);
                            begin();
                        } catch (e) { console.error(e); toast.error("Couldn't save the earlier workout. Try again."); }
                    }}
                >
                    Save it as finished and start new
                </Button>
            </div>
        </main>
    );
    if (loadFailed) return <main className={`${frame} justify-center p-6`} style={background}><LoadError onRetry={begin} /></main>;
    if (!session) return (
        <main className={`${frame} items-center justify-center`} style={background}>
            <Loader2 className="animate-spin w-8 h-8" style={{ color: 'var(--color-primary)' }} aria-label="Loading workout" />
        </main>
    );

    // ── Current set ──────────────────────────────────────────────────────────
    const { done, total } = progress(session);
    const exIndex = Math.min(session.cursor, session.exercises.length - 1);
    const ex = session.exercises[exIndex];
    const openSet = ex ? ex.sets.findIndex(s => !s.completed) : -1;
    const setIndex = ex ? (picked !== null && ex.sets[picked] ? picked : openSet) : -1;
    const current = ex && setIndex >= 0 ? ex.sets[setIndex] : null;
    const values = ex && current ? resolveSet(ex, setIndex, last[ex.name]) : null;
    const pairs = findPairs(session.exercises);
    const partner = ex && pairs[exIndex] >= 0 ? session.exercises[pairs[exIndex]] : null;
    const unit = ex?.target?.unit ?? 'reps';
    const weightStep = ex && (/barbell/i.test(ex.name) || Number(values?.weight) >= 100) ? 5 : 2.5;

    function logSet() {
        if (!session || !values || !current) return;
        haptics.success();
        if (current.completed) update({ ...patchSet(session, exIndex, setIndex, values) }, true);
        else update(completeSet(session, exIndex, setIndex, values), true);
        setPicked(null);
    }

    function goTo(index: number) {
        if (!session) return;
        haptics.tap();
        setPicked(null);
        update({ ...session, cursor: index });
    }

    function logSpokenSet(spoken: { exercise?: string; reps: number; weight: number }) {
        setSession(s => {
            if (!s) return s;
            const named = spoken.exercise ? s.exercises.findIndex(e => e.name.toLowerCase().includes(spoken.exercise!.toLowerCase())) : -1;
            const target = named >= 0 ? named : s.cursor;
            if (!s.exercises[target]) return s;
            const ready = s.exercises[target].sets.some(x => !x.completed) ? s : addSet(s, target);
            const next = completeSet(ready, target, ready.exercises[target].sets.findIndex(x => !x.completed), { weight: String(spoken.weight), reps: String(spoken.reps) });
            storeActiveSession(next);
            save(next);
            return next;
        });
    }

    const small = 'tap-target px-3 rounded-xl text-sm font-semibold gap-1.5 focus-ring';

    return (
        <main className={frame} style={background}>
            {/* ── Header ── */}
            <header className="px-3 pt-safe-bar pb-2 flex items-center gap-2 border-b border-[var(--color-border-light)]">
                <button type="button" onClick={() => router.push(session.editing ? '/schedule' : '/')} className="tap-target rounded-xl focus-ring text-[var(--color-text)]" aria-label={session.editing ? 'Back without saving' : 'Minimize, keep workout running'}>
                    <ChevronDown className="w-6 h-6" aria-hidden="true" />
                </button>
                <div className="flex-1 min-w-0">
                    <input
                        value={session.title}
                        onChange={e => update({ ...session, title: e.target.value })}
                        aria-label="Workout title"
                        className="hit-area w-full bg-transparent outline-none font-bold text-[var(--color-text)] truncate"
                        style={{ fontFamily: 'var(--font-display)' }}
                    />
                    <p className="text-sm tabular-nums text-[var(--color-text-muted)] flex items-center gap-1.5">
                        <span aria-label="Elapsed time">{session.editing ? `${session.editing.minutes} min` : clock(elapsedMs(session, now))}</span>
                        <span aria-hidden="true">·</span>
                        <span>{done} of {total} sets</span>
                        {saveState === 'phone' && <span className="flex items-center gap-1" style={{ color: 'var(--color-gold-text)' }}><CloudOff className="w-4 h-4" aria-hidden="true" />on phone</span>}
                    </p>
                </div>
                {!session.editing && (
                    <button type="button" onClick={() => update(togglePause(session))} className="tap-target rounded-xl focus-ring text-[var(--color-text)]" aria-label={session.pausedAt ? 'Resume clock' : 'Pause clock'}>
                        {session.pausedAt ? <Play className="w-5 h-5" aria-hidden="true" /> : <Pause className="w-5 h-5" aria-hidden="true" />}
                    </button>
                )}
                <button type="button" onClick={() => setSheet('finish')} className={small} style={{ color: 'var(--color-primary)', background: 'var(--color-primary-muted)' }}>Finish</button>
            </header>
            <div className="h-1" style={{ background: 'var(--color-bg-muted)' }} role="progressbar" aria-label="Sets done" aria-valuenow={done} aria-valuemin={0} aria-valuemax={total}>
                <div className="h-full transition-kinetic" style={{ width: `${total ? (done / total) * 100 : 0}%`, background: 'var(--color-gold)' }} />
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 space-y-4">
                {/* ── Current exercise ── */}
                {ex && (
                    <section aria-label={ex.name} className="p-4 space-y-4" style={{ background: 'var(--gradient-tile)', border: '1px solid var(--color-gold-border)', borderRadius: 'var(--radius-card)' }}>
                        <div>
                            <h1 className="text-xl font-bold text-[var(--color-text)]">{ex.name}</h1>
                            <p className="text-sm text-[var(--color-text-secondary)] mt-0.5">
                                {ex.target?.label ? `Target ${ex.sets.length} × ${ex.target.label}` : `${ex.sets.length} set${ex.sets.length > 1 ? 's' : ''}`}
                                {ex.target?.rest ? ` · rest ${ex.target.rest}s` : ''}
                            </p>
                            {partner && (
                                <p className="text-sm font-semibold mt-1 flex items-center gap-1.5" style={{ color: 'var(--color-primary)' }}>
                                    <Link2 className="w-4 h-4" aria-hidden="true" />Superset with {partner.name}
                                </p>
                            )}
                            {ex.target?.notes && <p className="text-sm mt-2 text-[var(--color-text)]">{ex.target.notes}</p>}
                            {last[ex.name] && (
                                <p className="text-sm mt-2 tabular-nums text-[var(--color-text-muted)]">
                                    Last time: {last[ex.name]!.sets.map(s => `${s.weight || 'BW'}×${s.reps ?? 0}`).join(', ')}
                                </p>
                            )}
                        </div>

                        <div className="flex flex-wrap gap-2" role="group" aria-label="Sets">
                            {ex.sets.map((s, i) => (
                                <button
                                    key={s.id}
                                    type="button"
                                    onClick={() => { haptics.tap(); setPicked(i); }}
                                    aria-pressed={i === setIndex}
                                    aria-label={s.completed ? `Set ${i + 1}, done, ${describeSet(ex, s)}. Edit` : `Set ${i + 1}, not done`}
                                    className="tap-target flex-1 px-2 rounded-xl text-sm font-semibold tabular-nums gap-1 focus-ring"
                                    style={{
                                        border: `2px solid ${i === setIndex ? 'var(--color-gold)' : s.completed ? 'transparent' : 'var(--color-border)'}`,
                                        background: s.completed ? 'color-mix(in srgb, var(--color-success) 18%, transparent)' : 'var(--color-bg-muted)',
                                        color: s.completed ? 'var(--chart-2)' : 'var(--color-text-secondary)',
                                    }}
                                >
                                    {s.completed ? <>{unit === 'reps' ? `${Number(s.weight) || 'BW'}×${s.reps}` : `${s.reps} ${unit}`}<Check className="w-4 h-4" aria-hidden="true" /></> : i + 1}
                                </button>
                            ))}
                        </div>

                        {current && values && (
                            <div className="space-y-3">
                                <Stepper label="Weight, lb" value={values.weight} step={weightStep} decimal emptyText={unit === 'reps' ? 'BW' : '–'} onChange={weight => update(patchSet(session, exIndex, setIndex, { weight }))} />
                                <Stepper label={unit === 'reps' ? 'Reps' : unit === 'sec' ? 'Seconds' : 'Minutes'} value={values.reps} step={unit === 'sec' ? 5 : 1} onChange={reps => update(patchSet(session, exIndex, setIndex, { reps }))} />
                            </div>
                        )}

                        <div className="flex flex-wrap gap-1 -mx-2 -mb-2 text-[var(--color-text-secondary)]">
                            <button type="button" className={small} onClick={() => { setPicked(null); update(addSet(session, exIndex)); }}><Plus className="w-4 h-4" aria-hidden="true" />Set</button>
                            <button type="button" className={small} onClick={() => setHistoryFor(ex.name)}><History className="w-4 h-4" aria-hidden="true" />History</button>
                            {current?.completed && (
                                <button type="button" className={small} onClick={() => { update(patchSet(session, exIndex, setIndex, { completed: false }), true); setPicked(null); }}>Mark not done</button>
                            )}
                            <button
                                type="button"
                                className={small}
                                onClick={() => {
                                    const before = session;
                                    const wholeExercise = setIndex < 0 || ex.sets.length === 1;
                                    setPicked(null);
                                    update(wholeExercise ? removeExercise(session, exIndex) : removeSet(session, exIndex, setIndex), true);
                                    toast(wholeExercise ? `Removed ${ex.name}` : `Removed set ${setIndex + 1}`, { action: { label: 'Undo', onClick: () => update(before, true) } });
                                }}
                            >
                                <Trash2 className="w-4 h-4" aria-hidden="true" />Remove {setIndex < 0 || ex.sets.length === 1 ? 'exercise' : `set ${setIndex + 1}`}
                            </button>
                        </div>
                    </section>
                )}

                {/* ── Everything else: tap to switch ── */}
                <ul className="space-y-2">
                    {session.exercises.map((e, i) => {
                        if (i === exIndex) return null;
                        const finished = e.sets.filter(s => s.completed).length;
                        const all = finished === e.sets.length;
                        return (
                            <li key={e.id}>
                                <button type="button" onClick={() => goTo(i)} className="w-full min-h-[56px] px-4 py-2.5 flex items-center justify-between gap-3 text-left rounded-2xl focus-ring" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border-light)' }}>
                                    <span className="min-w-0">
                                        <span className="block font-semibold text-[var(--color-text)] truncate">{e.name}</span>
                                        <span className="block text-sm text-[var(--color-text-muted)]">{e.sets.length} × {e.target?.label || 'sets'}</span>
                                    </span>
                                    <span className="shrink-0 text-sm font-semibold tabular-nums flex items-center gap-1" style={{ color: all ? 'var(--chart-2)' : 'var(--color-text-muted)' }}>
                                        {all ? <><Check className="w-4 h-4" aria-hidden="true" />Done</> : `${finished}/${e.sets.length}`}
                                    </span>
                                </button>
                            </li>
                        );
                    })}
                </ul>

                <div className="flex flex-wrap gap-2 items-center">
                    <Button variant="ghost" onClick={() => setSheet('picker')}><Plus className="w-4 h-4" aria-hidden="true" />Add exercise</Button>
                    {!session.editing && <WorkoutSpotter onSetDetected={logSpokenSet} />}
                </div>
            </div>

            {/* ── The one button that matters ── */}
            <div className="px-4 pt-3 pb-safe space-y-3 border-t border-[var(--color-border-light)]" style={{ background: 'var(--color-surface-elevated)' }}>
                {session.restEndsAt && (
                    <RestBar
                        endsAt={session.restEndsAt}
                        total={session.restTotal}
                        now={now}
                        onDone={endRest}
                        onAdjust={by => update({ ...session, restEndsAt: session.restEndsAt! + by * 1000, restTotal: Math.max(1, session.restTotal + by) })}
                    />
                )}
                {current && values ? (
                    <button type="button" onClick={logSet} disabled={!values.reps} className="w-full h-14 rounded-2xl text-lg font-bold text-white active:scale-[0.98] transition-transform focus-ring disabled:opacity-50" style={{ background: 'var(--color-primary-strong)' }}>
                        {!values.reps ? 'Enter reps to log' : `${current.completed ? 'Update' : 'Log'} set ${setIndex + 1}: ${describeSet(ex, values)}`}
                    </button>
                ) : (
                    <button type="button" onClick={() => setSheet(ex ? 'finish' : 'picker')} className="w-full h-14 rounded-2xl text-lg font-bold text-white focus-ring" style={{ background: 'var(--color-primary-strong)' }}>
                        {ex ? 'Finish workout' : 'Add an exercise'}
                    </button>
                )}
            </div>

            {/* ── Sheets ── */}
            {sheet === 'picker' && <ExercisePicker onSelect={name => update(addExercise(session, name))} onClose={() => setSheet(null)} />}
            {historyFor && <ExerciseHistoryModal exerciseName={historyFor} onClose={() => setHistoryFor(null)} />}
            <Modal isOpen={sheet === 'finish'} onClose={() => setSheet(null)} title={session.editing ? 'Save changes?' : done === total ? 'Finish workout?' : 'Finish early?'} size="sm">
                <p className="text-[var(--color-text-secondary)]">
                    {done === 0 ? 'No sets are logged yet.' : `${done} of ${total} sets done.${done < total ? ' The rest won’t be saved.' : ''}`}
                </p>
                <div className="mt-5 space-y-2">
                    <Button fullWidth disabled={done === 0 || finishing} onClick={finish}>{finishing ? 'Saving…' : session.editing ? 'Save changes' : 'Finish workout'}</Button>
                    <Button fullWidth variant="ghost" onClick={() => setSheet(null)}>Keep going</Button>
                    <button type="button" onClick={() => setSheet('discard')} className="w-full tap-target text-sm font-semibold rounded-xl focus-ring" style={{ color: 'var(--color-danger-text)' }}>{session.editing ? 'Delete this workout' : 'Discard workout'}</button>
                </div>
            </Modal>
            <Modal isOpen={sheet === 'discard'} onClose={() => setSheet(null)} title={session.editing ? 'Delete this workout?' : 'Discard this workout?'} size="sm">
                <p className="text-[var(--color-text-secondary)]">{done > 0 ? `${done} logged set${done > 1 ? 's' : ''} will be deleted. This can’t be undone.` : 'Nothing has been logged yet.'}</p>
                <div className="mt-5 space-y-2">
                    <Button fullWidth variant="danger" onClick={discard}>{session.editing ? 'Delete workout' : 'Discard workout'}</Button>
                    <Button fullWidth variant="ghost" onClick={() => setSheet(null)}>Keep it</Button>
                </div>
            </Modal>
        </main>
    );
}
