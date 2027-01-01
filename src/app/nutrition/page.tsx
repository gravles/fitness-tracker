'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { format, parseISO, isValid, subDays } from 'date-fns';
import { CalendarRange } from 'lucide-react';
import { toast } from 'sonner';
import {
  getDailyLog, saveFoodOp, getWorkouts, getSettings, addFavoriteFood, getFoodHistory,
  DailyLog, FoodItem, Workout, UserSettings, isAuthError,
} from '@/lib/api';
import { foodTotals } from '@/lib/food-merge';
import { applyFoodOp, asNewEntry, EntryGoneError, type FoodOp } from '@/lib/food-ops';
import { rankUsuals, type FoodDay } from '@/lib/usuals';
import { MutationQueue } from '@/lib/queue';
import { SYNCED_EVENT } from '@/components/SyncManager';
import { getPlannedMealsForRange, logPlannedMealAsEaten, skipPlannedMeal, PlannedMeal } from '@/lib/meal-plan-api';
import { useLanguage } from '@/components/LanguageProvider';
import { confirm } from '@/components/ConfirmDialog';
import { haptics } from '@/lib/haptics';
import { useOnReturn } from '@/lib/useOnReturn';
import { checkAndAwardBadges } from '@/lib/badges';
import { DateNavigator } from '@/components/DateNavigator';
import { FoodItemEditModal } from '@/components/daily-log/FoodItemEditModal';
import { GoalChips, buildGoalChips } from '@/components/kinetic/eat/GoalChips';
import { Timeline, FeedEntry } from '@/components/kinetic/eat/Timeline';
import { EatCapture, CaptureAction } from '@/components/kinetic/eat/EatCapture';
import { Usuals } from '@/components/kinetic/eat/Usuals';
import { DayDetailsCard } from '@/components/kinetic/eat/DayDetailsCard';
import { LoadError } from '@/components/ui';
import { ShareToPartnerSheet } from '@/components/ShareToPartnerSheet';
import { useActivePartners } from '@/components/useActivePartners';
import { buildMealPayload, buildActivityPayload } from '@/lib/partner-log-share';
import type { SharedItemType, SharedPayload } from '@/lib/partner-api';

const CAPTURE_ACTIONS: CaptureAction[] = ['voice', 'camera', 'barcode', 'text', 'scan', 'favorites'];

export default function EatPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { t } = useLanguage();

  // ?date= deep links (habit strip, calendar) land on that day's feed
  const [date, setDate] = useState(() => {
    const q = searchParams.get('date');
    if (q) {
      const parsed = parseISO(q);
      if (isValid(parsed)) return parsed;
    }
    return new Date();
  });
  const [log, setLog] = useState<DailyLog | null>(null);
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [planned, setPlanned] = useState<PlannedMeal[]>([]);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [loadError, setLoadError] = useState(false);
  /** The day `log` belongs to; until it matches the viewed day, nothing is shown as empty */
  const [loadedDate, setLoadedDate] = useState<string | null>(null);
  const [queued, setQueued] = useState<FoodOp[]>([]);
  const [history, setHistory] = useState<FoodDay[]>([]);
  const [shareTarget, setShareTarget] = useState<{ itemType: SharedItemType; payload: SharedPayload } | null>(null);
  const hasPartner = useActivePartners().length > 0;

  // Legacy deep links: /nutrition?tab=… belongs to the Meal Planner
  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab) router.replace(`/nutrition/planner?tab=${tab}`);
  }, [searchParams, router]);

  const dateStr = format(date, 'yyyy-MM-dd');

  // ?action= comes from the + menu, including when this screen is already open.
  // Clearing it after use lets the same shortcut be tapped again.
  const actionParam = searchParams.get('action') as CaptureAction | null;
  const requestedAction = actionParam && CAPTURE_ACTIONS.includes(actionParam) ? actionParam : null;
  const handleActionDone = useCallback(() => router.replace('/nutrition', { scroll: false }), [router]);

  const latestLoad = useRef(0);
  const loadDay = useCallback(async () => {
    const load = ++latestLoad.current;
    const [dayLog, dayWorkouts, dayPlanned, userSettings] = await Promise.allSettled([
      getDailyLog(dateStr),
      getWorkouts(dateStr),
      getPlannedMealsForRange(dateStr, dateStr),
      getSettings(),
    ]);
    if (load !== latestLoad.current) return; // the day changed while loading

    if (dayWorkouts.status === 'fulfilled') setWorkouts(dayWorkouts.value);
    if (dayPlanned.status === 'fulfilled') setPlanned(dayPlanned.value);
    if (userSettings.status === 'fulfilled') setSettings(userSettings.value);
    if (dayLog.status === 'fulfilled') {
      setLog(dayLog.value);
      setLoadedDate(dateStr);
      setLoadError(false);
    } else {
      // "Couldn't load" must never look like "nothing logged"
      console.error(dayLog.reason);
      if (!isAuthError(dayLog.reason)) setLoadError(true);
    }
    setQueued(MutationQueue.getQueue().filter(q => q.type === 'FOOD_OP').map(q => q.payload as FoodOp));
  }, [dateStr]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state updates land after the awaits
    loadDay();
    window.addEventListener(SYNCED_EVENT, loadDay);
    return () => window.removeEventListener(SYNCED_EVENT, loadDay);
  }, [loadDay]);

  useEffect(() => {
    getFoodHistory(format(subDays(new Date(), 28), 'yyyy-MM-dd')).then(setHistory, e => console.error('No usuals available', e));
  }, []);

  useOnReturn(loadDay);

  const dayLoaded = loadedDate === dateStr;
  const dayLog = dayLoaded ? log : null;

  // What the server has, plus changes still waiting on this phone
  const waiting = queued.filter(op => op.date === dateStr);
  const foodItems: FoodItem[] = waiting.reduce<FoodItem[]>((items, op) => {
    try { return applyFoodOp(items, op) ?? items; } catch { return items; }
  }, dayLog?.food_items ?? []);

  /** Save one change, refresh, and say so if it is only on this phone for now. */
  async function commit(op: FoodOp, failure: string): Promise<boolean> {
    try {
      const { queued: offline } = await saveFoodOp(op);
      if (offline) toast("You're offline. Saved on this phone, will sync later.");
      await loadDay();
      return true;
    } catch (e) {
      console.error(e);
      haptics.error();
      toast.error(e instanceof EntryGoneError ? e.message : failure);
      await loadDay();
      return false;
    }
  }

  async function handleDuplicate(item: FoodItem) {
    // Duplicates always land in TODAY's log, keeping the original entry's
    // time of day (duplicate yesterday's 08:10 breakfast → today 08:10).
    const todayStr = format(new Date(), 'yyyy-MM-dd');
    const copy = asNewEntry(item, todayStr);
    if (item.logged_at) {
      copy.logged_at = new Date(`${todayStr}T${format(new Date(item.logged_at), 'HH:mm:ss')}`).toISOString();
    }
    if (!await commit({ kind: 'append', date: todayStr, items: [copy] }, "Couldn't duplicate that")) return;
    haptics.success();
    toast.success(dateStr === todayStr ? `Added another '${item.name}'` : `Added '${item.name}' to today`, {
      action: { label: 'Undo', onClick: () => commit({ kind: 'remove', date: todayStr, target: copy }, "Couldn't undo") },
    });
    checkAndAwardBadges();
  }

  async function handleLogUsual(item: FoodItem) {
    haptics.success();
    const entry: FoodItem = { ...asNewEntry(item, dateStr), source: 'manual' };
    if (!await commit({ kind: 'append', date: dateStr, items: [entry] }, "Couldn't log that")) return;
    toast.success(`Logged ${item.name}`, {
      action: { label: 'Undo', onClick: () => commit({ kind: 'remove', date: dateStr, target: entry }, "Couldn't undo") },
    });
    checkAndAwardBadges();
  }

  async function handleDelete(index: number) {
    const item = foodItems[index];
    if (!item) return;
    if (!await commit({ kind: 'remove', date: dateStr, target: item }, "Couldn't delete that")) return;
    haptics.tap();
    toast(`Removed '${item.name}'`, {
      duration: 8000,
      action: { label: 'Undo', onClick: () => commit({ kind: 'append', date: dateStr, items: [item] }, "Couldn't undo") },
    });
  }

  async function handleFavorite(item: FoodItem) {
    try {
      await addFavoriteFood({
        name: item.name,
        calories: item.calories ?? 0,
        protein: item.protein ?? 0,
        carbs: item.carbs ?? 0,
        fat: item.fat ?? 0,
        portion_estimate: item.portion_estimate,
      });
      haptics.tap();
      toast.success(`Saved '${item.name}' to favorites`);
    } catch (e) {
      console.error(e);
      toast.error('Failed to save favorite');
    }
  }

  async function handleSaveEdit(updated: FoodItem, targetDate?: string) {
    const original = editingIndex === null ? null : foodItems[editingIndex];
    if (!original) return;
    setEditingIndex(null);
    if (targetDate) {
      // Add first, remove second: if anything fails midway the entry still exists
      if (!await commit({ kind: 'append', date: targetDate, items: [{ ...updated, id: crypto.randomUUID() }] }, "Couldn't move that")) return;
      if (!await commit({ kind: 'remove', date: dateStr, target: original }, `Copied, but the original is still on ${format(date, 'MMM d')}`)) return;
      toast.success(`Moved '${updated.name}' to ${format(new Date(`${targetDate}T00:00:00`), 'EEE, MMM d')}`);
      return;
    }
    await commit({ kind: 'replace', date: dateStr, target: original, updated }, "Couldn't save changes");
  }

  async function handleLogPlanned(meal: PlannedMeal) {
    try {
      await logPlannedMealAsEaten(meal);
      haptics.success();
      toast.success(`Logged '${meal.name}'`);
      await loadDay();
      checkAndAwardBadges();
    } catch (e) {
      console.error(e);
      toast.error('Failed to log planned meal');
    }
  }

  async function handleSkipPlanned(meal: PlannedMeal) {
    try {
      await skipPlannedMeal(meal.id);
      haptics.tap();
      toast(`Skipped '${meal.name}' — off plan`);
      await loadDay();
    } catch (e) {
      console.error(e);
      toast.error('Failed to skip planned meal');
    }
  }

  async function handleSkipAllPlanned(meals: PlannedMeal[]) {
    if (!await confirm({
      title: 'Off plan today?',
      message: `Skip the ${meals.length} remaining planned meals for this day? They stay in your plan history as skipped.`,
    })) return;
    try {
      await Promise.all(meals.map(m => skipPlannedMeal(m.id)));
      haptics.tap();
      toast(`Skipped ${meals.length} planned meals`);
      await loadDay();
    } catch (e) {
      console.error(e);
      toast.error('Failed to skip planned meals');
    }
  }

  // Build the timeline: timed entries in order, legacy (un-stamped) food first
  const timed: { at: string; entry: FeedEntry }[] = [];
  const legacy: FeedEntry[] = [];

  foodItems.forEach((item, index) => {
    const entry: FeedEntry = { kind: 'food', item, index };
    if (item.logged_at) timed.push({ at: item.logged_at, entry });
    else legacy.push(entry);
  });
  workouts.forEach(w => {
    if (w.created_at) timed.push({ at: w.created_at, entry: { kind: 'workout', workout: w } });
    else legacy.push({ kind: 'workout', workout: w });
  });
  timed.sort((a, b) => a.at.localeCompare(b.at));

  // Un-logged planned meals trail the feed as gold suggestions —
  // actual logged food always comes first
  const pendingPlanned = planned.filter(m => m.status === 'planned');
  const plannedEntries: FeedEntry[] = pendingPlanned.map(meal => ({ kind: 'planned', meal }));

  const entries: FeedEntry[] = [...legacy, ...timed.map(x => x.entry), ...plannedEntries];

  // Totals come from the entries when there are any, so waiting changes count too
  const totals = foodTotals(foodItems);
  const protein = foodItems.length ? totals.protein : (dayLog?.protein_grams ?? 0);
  const calories = foodItems.length ? totals.calories : (dayLog?.calories ?? 0);
  const movementMin = workouts.reduce((a, w) => a + (w.duration || 0), 0) || (dayLog?.movement_duration ?? 0);
  const chips = buildGoalChips({
    protein,
    targetProtein: settings?.target_protein ?? 0,
    calories,
    targetCalories: settings?.target_calories ?? 0,
    movementMin,
    movementDone: !!dayLog?.movement_completed,
    labels: { protein: t.nutrition.protein, calories: t.nutrition.calories, movement: t.dashboard.movement },
  });
  const now = new Date();
  const today = format(now, 'yyyy-MM-dd');
  const usuals = rankUsuals(history, {
    today,
    hour: dateStr === today ? now.getHours() + now.getMinutes() / 60 : null,
    already: foodItems,
  });
  const goalsMet = chips.filter(c => c.met).length;

  return (
    <main className="p-5 pt-11 pb-56 max-w-2xl mx-auto">
      <header className="flex justify-between items-center mb-3.5">
        <h1
          className="text-2xl font-extrabold text-[var(--color-text)]"
          style={{ fontFamily: 'var(--font-display)', letterSpacing: '-0.03em' }}
        >
          Eat<span style={{ color: 'var(--color-gold)' }}>.</span>
        </h1>
        <div className="flex items-center gap-3">
          <span className="text-xs font-bold" style={{ color: 'var(--color-text-secondary)' }}>
            {goalsMet} of 3 goals
          </span>
          {/* Meal planning entry point — labeled so it reads as "plan", not "calendar" */}
          <Link
            href="/nutrition/planner"
            className="hit-area flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-kinetic focus-ring"
            style={{ background: 'var(--color-gold-muted)', border: '1px solid var(--color-gold-border)', color: 'var(--color-gold-text)' }}
            aria-label="Open meal planner"
          >
            <CalendarRange className="w-4 h-4" aria-hidden="true" />
            Plan
          </Link>
        </div>
      </header>

      <DateNavigator date={date} setDate={setDate} />

      {loadError && !dayLoaded ? (
        <LoadError onRetry={loadDay} />
      ) : !dayLoaded ? (
        <div aria-label="Loading" className="space-y-3">
          {[72, 60, 60, 60].map((h, i) => <div key={i} className="skeleton" style={{ height: h, borderRadius: 16 }} />)}
        </div>
      ) : (
        <>
          <div className="mb-4">
            <GoalChips chips={chips} />
          </div>

          <Usuals items={usuals} onLog={handleLogUsual} />

          {waiting.length > 0 && (
            <p role="status" className="mb-3 text-xs font-semibold" style={{ color: 'var(--color-gold-text)' }}>
              {waiting.length} change{waiting.length > 1 ? 's' : ''} saved on this phone, waiting for a connection
            </p>
          )}

          {entries.length > 0 ? (
            <>
              <Timeline
                entries={entries}
                onDuplicate={handleDuplicate}
                onEdit={setEditingIndex}
                onDelete={handleDelete}
                onFavorite={handleFavorite}
                onShare={hasPartner ? item => setShareTarget({ itemType: 'logged_meal', payload: buildMealPayload([item], dateStr) }) : undefined}
                onShareWorkout={hasPartner ? w => setShareTarget({ itemType: 'logged_activity', payload: buildActivityPayload(w) }) : undefined}
                onLogPlanned={handleLogPlanned}
                onSkipPlanned={handleSkipPlanned}
              />
              {pendingPlanned.length >= 2 && (
                <button
                  onClick={() => handleSkipAllPlanned(pendingPlanned)}
                  className="mt-3 w-full text-center text-xs font-semibold tap-target focus-ring rounded-xl"
                  style={{ color: 'var(--color-text-muted)' }}
                >
                  Off plan today? Skip the {pendingPlanned.length} remaining planned meals
                </button>
              )}
            </>
          ) : (
            <div
              className="text-center text-sm px-4 py-10"
              style={{
                border: '1.5px dashed var(--color-border)',
                borderRadius: 16,
                color: 'var(--color-text-muted)',
              }}
            >
              Nothing logged {dateStr === format(new Date(), 'yyyy-MM-dd') ? 'yet today' : 'this day'} — capture a meal below.
            </div>
          )}

          <div className="mt-4">
            <DayDetailsCard dateStr={dateStr} log={dayLog} onSaved={loadDay} />
          </div>
        </>
      )}

      {editingIndex !== null && foodItems[editingIndex] && (
        <FoodItemEditModal
          item={foodItems[editingIndex]}
          entryDate={dateStr}
          allowDateMove
          onSave={handleSaveEdit}
          onClose={() => setEditingIndex(null)}
        />
      )}

      {/* Taller scrim: this page's floating stack is capture bar + nav */}
      <div aria-hidden="true" className="bottom-scrim" style={{ height: 210 }} />

      {/* Persistent capture bar, docked above the glass nav */}
      <div
        className="fixed inset-x-0 max-w-2xl mx-auto px-3.5 pointer-events-none"
        style={{ bottom: 'calc(max(14px, env(safe-area-inset-bottom)) + 68px)', zIndex: 'var(--z-nav, 50)' }}
      >
        <div
          className="glass-nav glass-dense pointer-events-auto px-4 pt-2 pb-3"
          style={{ borderRadius: 22 }}
        >
          <div
            aria-hidden="true"
            className="mx-auto mb-2"
            style={{ width: 36, height: 4, borderRadius: 100, background: 'var(--color-bg-muted)' }}
          />
          <EatCapture dateStr={dateStr} requestedAction={requestedAction} onActionHandled={handleActionDone} onLogged={loadDay} />
        </div>
      </div>

      {shareTarget && (
        <ShareToPartnerSheet
          open
          onClose={() => setShareTarget(null)}
          itemType={shareTarget.itemType}
          payload={shareTarget.payload}
        />
      )}
    </main>
  );
}
