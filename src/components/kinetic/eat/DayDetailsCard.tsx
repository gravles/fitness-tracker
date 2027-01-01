'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { Plus, Minus } from 'lucide-react';
import { toast } from 'sonner';
import { useLanguage } from '@/components/LanguageProvider';
import { DailyLog, upsertDailyLog } from '@/lib/api';
import { checkAndAwardBadges } from '@/lib/badges';
import { haptics } from '@/lib/haptics';
import { isFoodDayComplete } from '@/lib/nutrition-status';

interface Props {
  dateStr: string;
  log: DailyLog | null;
  onSaved: () => void | Promise<void>;
}

/**
 * Day-level nutrition details that used to live on the /log Nutrition tab:
 * the "all logged" completion toggle (feeds streaks/checklist), the standard
 * drinks counter, and the eating window. Saves are debounced partial upserts.
 */
export function DayDetailsCard({ dateStr, log, onSaved }: Props) {
  const { t } = useLanguage();
  const [logged, setLogged] = useState(false);
  const [drinks, setDrinks] = useState(0);
  const [windowStart, setWindowStart] = useState('');
  const [windowEnd, setWindowEnd] = useState('');
  // Edits not yet on the server. Quick taps on different controls merge into one save.
  const pending = useRef<{ date: string; patch: Partial<DailyLog> } | null>(null);
  const [editingDate, setEditingDate] = useState<string | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onSavedRef = useRef(onSaved);
  useEffect(() => { onSavedRef.current = onSaved; });
  const flushRef = useRef<() => void>(() => {});

  const flush = useCallback(async () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = null;
    const edit = pending.current;
    if (!edit) return;
    try {
      await upsertDailyLog({ date: edit.date, ...edit.patch });
      // Keep anything tapped while this save was in flight
      if (pending.current === edit) {
        pending.current = null;
        setEditingDate(null);
      }
      await onSavedRef.current();
      checkAndAwardBadges();
    } catch (e) {
      console.error(e);
      toast.error("Couldn't save the day details", { action: { label: 'Retry', onClick: () => flushRef.current() } });
    }
  }, []);
  useEffect(() => { flushRef.current = flush; }, [flush]);

  // Leaving the screen, the day or the app must not lose the last tap
  useEffect(() => () => { flush(); }, [dateStr, flush]);
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') flush(); };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, [flush]);

  // Re-sync whenever a fresh log arrives (day switch, voice-logged drinks,
  // another device), unless this day has an edit still on its way.
  // State is adjusted during render (the React-sanctioned pattern), not in an effect.
  const [synced, setSynced] = useState<{ log: DailyLog | null; date: string } | null>(null);
  const editing = editingDate === dateStr;
  if ((synced?.log !== log || synced?.date !== dateStr) && !editing) {
    setSynced({ log, date: dateStr });
    setLogged(isFoodDayComplete(log));
    setDrinks(log?.alcohol_drinks ?? 0);
    setWindowStart(log?.eating_window_start ?? '');
    setWindowEnd(log?.eating_window_end ?? '');
  }

  function queueSave(patch: Partial<DailyLog>) {
    const earlier = pending.current?.date === dateStr ? pending.current.patch : {};
    pending.current = { date: dateStr, patch: { ...earlier, ...patch } };
    setEditingDate(dateStr);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(flush, 700);
  }

  return (
    <section
      aria-label="Day details"
      className="px-3.5 py-3 space-y-3"
      style={{
        background: 'var(--color-surface)',
        border: '1px solid var(--color-border-light)',
        borderRadius: 16,
      }}
    >
      {/* Nutrition complete toggle — drives the checklist ring & streaks */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[13px] font-bold" style={{ color: logged ? 'var(--chart-2)' : 'var(--color-text)' }}>
            {t.nutrition.allLogged}
          </p>
          <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
            {logged ? t.nutrition.markedComplete : t.nutrition.toggleWhenDone}
          </p>
        </div>
        <button
          onClick={() => {
            const next = !logged;
            setLogged(next);
            haptics.tap();
            queueSave({ nutrition_logged: next });
          }}
          role="switch"
          aria-checked={logged}
          aria-label={logged ? 'Mark nutrition as incomplete' : 'Mark nutrition as complete'}
          className="hit-area relative w-12 h-6 rounded-full transition-colors shrink-0 focus-ring"
          style={{ background: logged ? 'var(--color-success)' : 'var(--color-bg-muted)' }}
        >
          <span
            className="absolute top-1 left-1 bg-white w-4 h-4 rounded-full transition-transform shadow-sm"
            style={{ transform: logged ? 'translateX(24px)' : 'translateX(0)' }}
          />
        </button>
      </div>

      {/* Standard drinks */}
      <div className="flex items-center justify-between gap-2">
        <p className="text-[13px] font-semibold" style={{ color: 'var(--color-text-secondary)' }}>
          {t.alcohol.standardDrinks}
        </p>
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              const next = Math.max(0, drinks - 1);
              setDrinks(next);
              queueSave({ alcohol_drinks: next });
            }}
            aria-label="One drink fewer"
            className="hit-area w-9 h-9 rounded-full flex items-center justify-center focus-ring active:scale-95 transition-transform"
            style={{ background: 'var(--color-bg-subtle)', color: 'var(--color-text-muted)' }}
          >
            <Minus className="w-4 h-4" aria-hidden="true" />
          </button>
          <span className="text-lg font-bold w-6 text-center tabular-nums text-[var(--color-text)]" aria-live="polite">
            {drinks}
          </span>
          <button
            onClick={() => {
              const next = drinks + 1;
              setDrinks(next);
              queueSave({ alcohol_drinks: next });
            }}
            aria-label="One drink more"
            className="hit-area w-9 h-9 rounded-full flex items-center justify-center text-white focus-ring active:scale-95 transition-transform"
            style={{ background: 'var(--color-primary-strong)' }}
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Eating window */}
      <div>
        <p className="text-xs font-bold uppercase tracking-wider mb-1" style={{ color: 'var(--color-text-muted)' }}>
          {t.nutrition.eatingWindow}
        </p>
        <div className="flex items-center gap-2">
          <input
            type="time"
            value={windowStart}
            aria-label="Eating window start"
            onChange={e => { setWindowStart(e.target.value); queueSave({ eating_window_start: e.target.value || null, eating_window_end: windowEnd || null }); }}
            className="flex-1 min-w-0 min-h-[44px] p-2 rounded-xl text-sm font-medium text-[var(--color-text)]"
            style={{ background: 'var(--color-bg-subtle)', border: '1px solid var(--color-border-light)' }}
          />
          <span style={{ color: 'var(--color-text-muted)' }}>–</span>
          <input
            type="time"
            value={windowEnd}
            aria-label="Eating window end"
            onChange={e => { setWindowEnd(e.target.value); queueSave({ eating_window_start: windowStart || null, eating_window_end: e.target.value || null }); }}
            className="flex-1 min-w-0 min-h-[44px] p-2 rounded-xl text-sm font-medium text-[var(--color-text)]"
            style={{ background: 'var(--color-bg-subtle)', border: '1px solid var(--color-border-light)' }}
          />
        </div>
      </div>
    </section>
  );
}
