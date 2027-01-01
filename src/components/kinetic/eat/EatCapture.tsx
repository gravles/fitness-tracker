'use client';

import { useState, useEffect } from 'react';
import { Mic, Camera, Barcode, Keyboard, ChefHat, Heart, Loader2, Brain, Users, Check } from 'lucide-react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';
import { useLanguage } from '@/components/LanguageProvider';
import { Modal } from '@/components/ui';
import { VoiceInput } from '@/components/VoiceInput';
import { FoodCamera } from '@/components/FoodCamera';
import { BarcodeScanner } from '@/components/BarcodeScanner';
import { TextLogModal } from '@/components/TextLogModal';
import { MenuScanner } from '@/components/MenuScanner';
import { FoodSelector } from '@/components/FoodSelector';
import { ReviewSheet } from '@/components/kinetic/eat/ReviewSheet';
import { WorkoutChatModal } from '@/components/WorkoutChatModal';
import { appendFoodItems, mutateDailyLog, addWorkout, syncMovement, FoodItem, FoodSource } from '@/lib/api';
import { asNewEntry } from '@/lib/food-ops';
import { checkAndAwardBadges } from '@/lib/badges';
import { haptics } from '@/lib/haptics';
import { authHeaders } from '@/lib/supabase';
import { useActivePartners } from '@/components/useActivePartners';
import { notifyShareResult } from '@/components/notifyShareResult';
import { shareWithPartners } from '@/lib/partner-api';
import { buildMealPayload } from '@/lib/partner-log-share';

export type CaptureAction = 'voice' | 'camera' | 'barcode' | 'text' | 'scan' | 'favorites';

/** Shape of /api/ai/process-intent responses (voice + text log flows) */
interface CaptureIntent {
  error?: string;
  intent?: string;
  original?: string;
  data?: {
    items?: (FoodItem & { alcohol_units?: number })[];
    item?: string;
  };
}

type NewWorkout = Parameters<typeof addWorkout>[0];

interface EatCaptureProps {
  dateStr: string;
  /** Capture flow requested from elsewhere, e.g. the + menu (/nutrition?action=…) */
  requestedAction?: CaptureAction | null;
  /** Called once the request is handled, so the same action can be asked for again */
  onActionHandled?: () => void;
  /** Called after anything is logged so the feed refreshes */
  onLogged: () => void | Promise<void>;
}

const tileStyle: React.CSSProperties = {
  borderRadius: 14,
  background: 'var(--color-gold-muted)',
  border: '1px solid var(--color-gold-border)',
};

/**
 * The Eat screen's capture hub — voice, snap, barcode, type, menu scan, and
 * favorites/recent/saved meals — writing straight into the day's log via
 * appendFoodItems. Replaces the old /log NutritionSection capture grid.
 */
export function EatCapture({ dateStr, requestedAction = null, onActionHandled, onLogged }: EatCaptureProps) {
  const { t } = useLanguage();
  const [showCamera, setShowCamera] = useState(false);
  const [showBarcode, setShowBarcode] = useState(false);
  const [showText, setShowText] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [showFavorites, setShowFavorites] = useState(false);
  const [showWorkoutChat, setShowWorkoutChat] = useState(false);
  const [chatInitialInput, setChatInitialInput] = useState('');
  const [voiceSignal, setVoiceSignal] = useState(0);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [loadingAI, setLoadingAI] = useState(false);
  // Anything the AI read goes past the user before it is logged
  const [review, setReview] = useState<{ items: FoodItem[]; source: FoodSource; heard?: string; drinks: number } | null>(null);
  const partners = useActivePartners();
  // Session-scoped on purpose: "eating with" resets when you leave the screen
  const [eatingWithIds, setEatingWithIds] = useState<string[]>([]);

  useEffect(() => {
    if (!requestedAction) return;
    if (requestedAction === 'voice') setVoiceSignal(n => n + 1);
    else if (requestedAction === 'camera') setShowCamera(true);
    else if (requestedAction === 'barcode') setShowBarcode(true);
    else if (requestedAction === 'text') setShowText(true);
    else if (requestedAction === 'scan') setShowMenu(true);
    else if (requestedAction === 'favorites') setShowFavorites(true);
    onActionHandled?.();
  }, [requestedAction, onActionHandled]);

  /** Returns false (after telling the user) when nothing was saved. */
  async function logItems(items: FoodItem[], source: FoodSource): Promise<boolean> {
    const entries: FoodItem[] = items.map(i => ({ ...asNewEntry(i, dateStr), source }));
    try {
      const { queued } = await appendFoodItems(dateStr, entries);
      if (queued) toast("You're offline. Saved on this phone, will sync later.");
    } catch (error) {
      console.error(error);
      haptics.error();
      toast.error("Couldn't save that. Nothing was changed.", {
        duration: 10000,
        action: { label: 'Retry', onClick: () => logItems(items, source) },
      });
      return false;
    }
    haptics.success();
    await onLogged();
    checkAndAwardBadges();

    const eatingWith = partners.filter(p => eatingWithIds.includes(p.id));
    if (eatingWith.length > 0) {
      shareWithPartners(eatingWith, 'logged_meal', buildMealPayload(entries, dateStr))
        .then(({ sent, error }) => notifyShareResult(sent, error, t));
    }
    return true;
  }

  /** Bump the day's drink count (voice/photo flows can detect alcohol) */
  async function addDrinks(units: number) {
    await mutateDailyLog(dateStr, day => ({ alcohol_drinks: (day?.alcohol_drinks ?? 0) + units }));
    await onLogged();
  }

  /** Append free text to the day's note when no food was detected */
  async function appendNote(text: string) {
    await mutateDailyLog(dateStr, day => ({ daily_note: [day?.daily_note, text].filter(Boolean).join(' ') }));
  }

  async function handleIntent(intent: CaptureIntent) {
    if (intent.error) {
      toast.error('Voice Error: ' + intent.error);
      return;
    }
    if (intent.intent === 'log_food') {
      if (intent.data?.items?.length) {
        setReview({
          items: intent.data.items,
          source: 'voice',
          heard: intent.original,
          drinks: intent.data.items.reduce((sum, i) => sum + (i.alcohol_units || 0), 0),
        });
      } else if (intent.data?.item) {
        await appendNote(intent.data.item);
        toast('Voice text added to the day note (no items detected)');
      }
    } else if (intent.intent === 'log_workout') {
      setChatInitialInput(intent.original || '');
      setShowWorkoutChat(true);
    } else {
      toast.error(`Could not understand: "${intent.original}"`);
    }
  }

  const staticTiles = [
    { icon: Camera, ariaLabel: 'Snap a photo of your meal', open: () => setShowCamera(true) },
    { icon: Barcode, ariaLabel: 'Scan a barcode', open: () => setShowBarcode(true) },
    { icon: Keyboard, ariaLabel: 'Type what you ate', open: () => setShowText(true) },
    { icon: ChefHat, ariaLabel: 'Scan a restaurant menu', open: () => setShowMenu(true) },
    { icon: Heart, ariaLabel: 'Favorites, recent & saved meals', open: () => setShowFavorites(true) },
  ];

  return (
    <>
      {partners.length > 0 && (
        <div className="mb-2">
          <div className="flex items-center flex-wrap gap-1.5">
            <span className="text-xs font-bold" style={{ color: 'var(--color-text-muted)' }}>
              {t.partner.logShare.eatingWith}:
            </span>
            {partners.map(p => {
              const on = eatingWithIds.includes(p.id);
              return (
                <button
                  key={p.id}
                  aria-pressed={on}
                  onClick={() => setEatingWithIds(ids => on ? ids.filter(id => id !== p.id) : [...ids, p.id])}
                  className="hit-area flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border transition-kinetic focus-ring"
                  style={on
                    ? { background: 'var(--color-gold-muted)', borderColor: 'var(--color-gold)', color: 'var(--color-gold-text)' }
                    : { background: 'transparent', borderColor: 'var(--color-border)', color: 'var(--color-text-muted)' }}
                >
                  {on ? <Check className="w-3 h-3" aria-hidden="true" /> : <Users className="w-3 h-3" aria-hidden="true" />}
                  {p.otherName || p.invitee_email}
                </button>
              );
            })}
          </div>
          {eatingWithIds.length > 0 && (
            <p className="mt-1 text-xs" style={{ color: 'var(--color-text-muted)' }}>{t.partner.logShare.eatingWithHint}</p>
          )}
        </div>
      )}

      {/* Compact capture bar — voice tile first, with live listening state */}
      <div className="flex justify-between gap-1.5">
        <VoiceInput
          startSignal={voiceSignal}
          onStateChange={(listening, processing) => setVoiceBusy(listening || processing)}
          onIntentDetected={handleIntent}
          customTrigger={(onClick, isListening, isProcessing) => (
            <button
              onClick={onClick}
              disabled={isProcessing}
              aria-label="Log with voice"
              title="Log with voice"
              className="flex-1 flex items-center justify-center tap-target focus-ring transition-kinetic active:scale-[0.95]"
              style={isListening ? { ...tileStyle, background: 'var(--color-danger)', borderColor: 'var(--color-danger)' } : tileStyle}
            >
              {isProcessing
                ? <Loader2 className="w-[18px] h-[18px] animate-spin" style={{ color: 'var(--color-gold-text)' }} aria-hidden="true" />
                : <Mic className="w-[18px] h-[18px]" style={{ color: isListening ? '#fff' : 'var(--color-gold-text)' }} aria-hidden="true" />}
            </button>
          )}
        />
        {staticTiles.map(({ icon: Icon, ariaLabel, open }) => (
          <button
            key={ariaLabel}
            onClick={open}
            aria-label={ariaLabel}
            title={ariaLabel}
            className="flex-1 flex items-center justify-center tap-target focus-ring transition-kinetic active:scale-[0.95]"
            style={tileStyle}
          >
            <Icon className="w-[18px] h-[18px]" style={{ color: 'var(--color-gold-text)' }} aria-hidden="true" />
          </button>
        ))}
      </div>
      {voiceBusy && (
        <p role="status" className="mt-1.5 text-center text-xs font-bold" style={{ color: 'var(--color-gold-text)' }}>
          {t.nutrition.listening}
        </p>
      )}

      {/* ── Capture flows ── */}
      {showCamera && (
        <Modal isOpen onClose={() => setShowCamera(false)} aria-label={t.dashboard.snapMeal} size="sm">
          <FoodCamera
            autoStart
            onClose={() => setShowCamera(false)}
            onCapture={async (img) => {
              setShowCamera(false);
              setLoadingAI(true);
              const controller = new AbortController();
              const timeoutId = setTimeout(() => controller.abort(), 30000);
              try {
                const res = await fetch('/api/ai/analyze-food', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
                  body: JSON.stringify({ image: img }),
                  signal: controller.signal,
                });
                clearTimeout(timeoutId);
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || `Server error ${res.status}`);
                setReview({
                  source: 'photo',
                  drinks: data.alcohol_units || 0,
                  items: [{
                    name: data.name || 'Scanned Meal',
                    portion_estimate: data.portion_estimate,
                    calories: data.calories,
                    protein: data.protein,
                    carbs: data.carbs,
                    fat: data.fat,
                  }],
                });
              } catch (err) {
                clearTimeout(timeoutId);
                console.error(err);
                const e = err as { name?: string; message?: string };
                toast.error(e.name === 'AbortError'
                  ? 'Analysis timed out. Please try again.'
                  : 'AI Error: ' + (e.message || 'Failed to analyze food.'));
              } finally {
                setLoadingAI(false);
              }
            }}
          />
        </Modal>
      )}

      {showBarcode && (
        <Modal isOpen onClose={() => setShowBarcode(false)} aria-label={t.dashboard.barcode} size="sm">
          <BarcodeScanner
            onResult={async (food) => {
              setShowBarcode(false);
              if (await logItems([{ ...food, quantity: 1 }], 'barcode')) toast.success(`Logged '${food.name}'`);
            }}
            onClose={() => setShowBarcode(false)}
          />
        </Modal>
      )}

      <TextLogModal
        isOpen={showText}
        onClose={() => setShowText(false)}
        onProcessed={async (intent) => {
          setShowText(false);
          await handleIntent(intent);
        }}
        onWorkoutRequest={(text) => {
          setShowText(false);
          setChatInitialInput(text);
          setShowWorkoutChat(true);
        }}
      />

      {review && (
        <ReviewSheet
          items={review.items}
          heard={review.heard}
          drinks={review.drinks}
          onClose={() => setReview(null)}
          onConfirm={async (items, drinks) => {
            const { source } = review;
            setReview(null);
            if (items.length && !await logItems(items, source)) return;
            try {
              if (drinks > 0) await addDrinks(drinks);
            } catch (e) {
              console.error(e);
              toast.error("The food is logged, but the drinks weren't. Add them under Day details.");
              return;
            }
            toast.success([items.map(i => i.name).join(', '), drinks > 0 ? `${drinks} drink${drinks === 1 ? '' : 's'}` : ''].filter(Boolean).join(' + ') + ' logged');
          }}
        />
      )}

      {showMenu && (
        <MenuScanner
          onClose={() => setShowMenu(false)}
          onLog={async (item) => {
            setShowMenu(false);
            if (await logItems([item], 'manual')) toast.success(`Logged '${item.name}'`);
          }}
        />
      )}

      {showFavorites && (
        <FoodSelector
          onClose={() => setShowFavorites(false)}
          onSelect={async (items: FoodItem[]) => {
            setShowFavorites(false);
            if (await logItems(items, 'manual')) toast.success(`Added: ${items.map(i => i.name).join(', ')}`);
          }}
        />
      )}

      <WorkoutChatModal
        isOpen={showWorkoutChat}
        onClose={() => setShowWorkoutChat(false)}
        initialData={chatInitialInput}
        onSave={async (workout: NewWorkout) => {
          try {
            await addWorkout({ ...workout, date: dateStr });
            // The workout is saved at this point; a stale daily total must not invite a second log
            await syncMovement(dateStr).catch(e => console.error('Movement total not updated', e));
            haptics.success();
            toast.success(`Logged workout: ${workout.activity_type}`);
            await onLogged();
            checkAndAwardBadges();
          } catch (e) {
            console.error(e);
            toast.error('Failed to save workout');
          }
        }}
      />

      {loadingAI && createPortal(
        <div
          role="status"
          className="fixed inset-0 z-[200] flex flex-col items-center justify-center"
          style={{ background: 'color-mix(in srgb, var(--color-bg) 85%, transparent)', backdropFilter: 'blur(4px)', color: 'var(--color-primary)' }}
        >
          <Brain className="w-8 h-8 animate-pulse mb-2" aria-hidden="true" />
          <p className="text-sm font-bold animate-pulse">{t.nutrition.analyzingFood}</p>
        </div>,
        document.body,
      )}
    </>
  );
}
