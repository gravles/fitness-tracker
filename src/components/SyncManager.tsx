'use client';

import { useEffect, useRef } from 'react';
import { MutationQueue, RequestQueueItem } from '@/lib/queue';
import { upsertDailyLog, addWorkout, updateSettings, runFoodOp, isOfflineError } from '@/lib/api';
import { EntryGoneError } from '@/lib/food-ops';
import { finishSession } from '@/lib/workout-session-api';
import { toast } from 'sonner';
import { Wifi, WifiOff, RefreshCw } from 'lucide-react';

/** Fired after queued changes reach the server, so open screens can reload. */
export const SYNCED_EVENT = 'kinetic-synced';

async function processItem(item: RequestQueueItem) {
    switch (item.type) {
        case 'FOOD_OP':
            try {
                await runFoodOp(item.payload);
            } catch (error) {
                // The entry it edited is gone; replaying can never succeed
                if (!(error instanceof EntryGoneError)) throw error;
            }
            break;
        case 'SAVE_SESSION':
            await finishSession(item.payload);
            break;
        case 'LOG_DAILY': {
            // Older queued payloads may be a whole-day snapshot: union its food
            // with the server's instead of replacing.
            const payload = { ...item.payload };
            if (Array.isArray(payload.food_items)) {
                const [{ getDailyLog }, { unionFoodItems, foodTotals }] = await Promise.all([
                    import('@/lib/api'),
                    import('@/lib/food-merge'),
                ]);
                const server = payload.date ? await getDailyLog(payload.date) : null;
                payload.food_items = unionFoodItems(server?.food_items ?? [], payload.food_items);
                const totals = foodTotals(payload.food_items);
                payload.calories = totals.calories;
                payload.protein_grams = totals.protein;
                payload.carbs_grams = totals.carbs;
                payload.fat_grams = totals.fat;
            }
            await upsertDailyLog(payload);
            break;
        }
        case 'ADD_WORKOUT': {
            const workout = { ...item.payload };
            delete workout.id; // temporary id from the optimistic return
            await addWorkout(workout);
            break;
        }
        case 'UPDATE_SETTINGS':
            await updateSettings(item.payload);
            break;
        default:
            console.warn('Unknown queue item type:', item.type);
    }
}

/** Replays changes made offline, in order, whenever the connection comes back. */
export function SyncManager() {
    const running = useRef(false);

    useEffect(() => {
        async function processQueue() {
            if (running.current || !navigator.onLine || MutationQueue.getQueue().length === 0) return;
            running.current = true;
            let synced = 0;
            let failed = 0;
            try {
                for (const item of MutationQueue.getQueue()) {
                    try {
                        await processItem(item);
                        MutationQueue.remove(item.id);
                        synced++;
                    } catch (error) {
                        console.error('Failed to sync item:', item.type, error);
                        failed++;
                        if (isOfflineError(error)) break; // still offline: keep the rest in order
                    }
                }
            } finally {
                running.current = false;
            }
            if (synced > 0) {
                toast.success(`Synced ${synced} change${synced > 1 ? 's' : ''}`, { icon: <RefreshCw className="w-4 h-4" /> });
                window.dispatchEvent(new Event(SYNCED_EVENT));
            }
            if (failed > 0 && navigator.onLine) {
                toast.error(`${failed} change${failed > 1 ? 's' : ''} couldn't sync yet. Still saved on this phone.`);
            }
        }

        const handleOnline = () => {
            toast.success('Back online', { icon: <Wifi className="w-4 h-4" /> });
            processQueue();
        };
        const handleOffline = () => {
            toast("You're offline. Food and workouts will save on this phone.", { icon: <WifiOff className="w-4 h-4" /> });
        };
        const handleVisible = () => {
            if (document.visibilityState === 'visible') processQueue();
        };

        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);
        document.addEventListener('visibilitychange', handleVisible);
        processQueue();

        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
            document.removeEventListener('visibilitychange', handleVisible);
        };
    }, []);

    return null;
}
