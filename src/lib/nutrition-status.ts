/**
 * What counts as "food logged" for a day.
 *
 * `daily_logs.nutrition_logged` defaults to TRUE in the database, so any write
 * that creates the row (a sleep check-in, a workout) looks like a completed
 * food day. Never read the flag on its own: a day counts only when it has food.
 */
interface NutritionFields {
    nutrition_logged?: boolean | null;
    calories?: number | null;
    protein_grams?: number | null;
    food_items?: unknown[] | null;
}

export function hasFood(log: NutritionFields | null | undefined): boolean {
    if (!log) return false;
    return (log.calories ?? 0) > 0 || (log.protein_grams ?? 0) > 0 || (log.food_items?.length ?? 0) > 0;
}

/** The user said "that's everything for today", and there is food behind it. */
export function isFoodDayComplete(log: NutritionFields | null | undefined): boolean {
    return !!log?.nutrition_logged && hasFood(log);
}
