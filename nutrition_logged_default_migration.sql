-- nutrition_logged defaulted to TRUE, so a sleep check-in or a workout that
-- created the day's row marked food as complete with nothing logged.
-- The app no longer trusts the flag without food (src/lib/nutrition-status.ts),
-- so this is optional tidy-up, safe to run at any time.
ALTER TABLE daily_logs ALTER COLUMN nutrition_logged SET DEFAULT FALSE;

UPDATE daily_logs
SET nutrition_logged = FALSE
WHERE nutrition_logged
  AND COALESCE(calories, 0) = 0
  AND COALESCE(protein_grams, 0) = 0
  AND COALESCE(jsonb_array_length(CASE WHEN jsonb_typeof(food_items) = 'array' THEN food_items END), 0) = 0;
