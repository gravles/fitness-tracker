# Changelog

All notable changes to Kinetic (formerly Life Logger) are documented here.

<!-- changelog-routine: last-reviewed-commit 143de2b (2026-12-07). The scheduled changelog routine reviews commits after this hash. -->

## [Unreleased]

_Nothing yet._

---

## [2.5.0] — 2026-10-14

### Share Meals & Activities with Partners
- **Share after the fact**: "Share with partner" on any food in the Eat timeline, and a share button on logged workouts (Eat timeline and Workout hub)
- **Tag while logging**: "Did this with…" partner chips on the custom workout form, and an "Eating with" toggle on the Eat capture bar that shares everything you log while it's on
- **Inbox "Log it"** opens a review step: pick your own portion for meals (scaled via the quantity multiplier); set your own duration and optional calories for activities. Warns if a same-kind workout is already logged that day (e.g. synced from Strava). Logs to the day it happened by default
- Activity shares carry type, duration, intensity, distance, elevation and notes only — the sender's heart rate, calories burned and Strava ids are never copied
- Migration: `partner_log_share_migration.sql` (widens the `item_type` check on `partner_shared_items`). Without it, sharing these types shows a "not enabled on the server yet" message

### Starting-Weight Reset
- Settings → My Targets → **Starting weight** card shows your first weigh-in with a reset button (in your unit) or remove option
- One-tap fix offered to users affected by the onboarding kg/lbs bug below

### PDF Menus in the Menu Scanner
- New **Upload PDF Menu** button on the menu scanner's camera step (PDF only, 3 MB cap); PDFs are sent to the AI as documents, photos as images

### Fixes
- Onboarding saved the first weigh-in in kg while the rest of the app stores lbs (a 180 lb entry became 81.6), skewing weight trends — now saves lbs
- Eat day-details card showed a stale drink count until a full reload when drinks were added elsewhere (voice, check-in, another device)

---

## [2.4.0] — 2026-07-22

### Kinetic Redesign & Rebrand
- **Life Logger is now Kinetic** — new name, K logomark, manifest and app name
- Floating glass pill navigation (Home · Workout · Eat · Trends) with a context-aware gold **+** button that opens a capture sheet (voice, snap, barcode, type, favorites, workout)
- Bento **Home**: nutrition rings, weight/movement sparklines, habit strip, coach banner, wellness check-in; XP display is now optional (toggle in More)
- **Eat** (`/nutrition`) is now the food logger: inline voice / snap / barcode / type / menu / favorites capture, a timeline with skippable planned meals, date/time editing with proportional macro preview, and a day-details card
- Meal Planner moved to `/nutrition/planner` (the "Plan" pill in the Eat header)
- Workout hub restyled with today's activity at the top; active session gets set pills, ghost values from last time, rest bar and a log-set button
- `/log` dissolved into the tabs — old deep links redirect
- New **More** hub collecting Coach, Programs, Meal Planner, Progress Photos, Body Metrics, Supplements, History, Partners, Settings and Help
- Withings sync button surfaced in the Trends header

### Readiness Score & Morning Check-In
- Transparent 0–100 **readiness score** from your own logs (no wearable required): sleep, yesterday's energy, alcohol, and acute:chronic training load — labelled Primed / Ready / Steady / Recovery with a training recommendation and a "why?" breakdown
- **Morning check-in** auto-opens on the first Home visit of the day if sleep isn't logged: sleep and energy (1–5) plus drinks last night; skippable once per day
- Readiness card on Home with the score ring, today's steps and the component breakdown
- MCP `get_readiness` tool

### Android Health Connect
- Syncs **sleep sessions** (with stage minutes), **daily steps** and **resting heart rate** on app open
- Tracked sleep overrides the manual 1–5 sleep rating in readiness; resting HR compared against your 28-day baseline adjusts the score
- Settings card (Android app only) with Connect + Sync now
- Migrations: `sleep_records_migration.sql`; `daily_logs.steps` / `resting_heartrate` columns

### Supplements & Medications
- New **Supplements & Meds** page (More hub): Today / My Stack / History tabs with adherence %
- Add/edit with a schedule builder (recurring days, multiple times per day, as-needed/PRN)
- Per-dose push reminders; Today's-doses card on Home
- Six MCP coach tools (save/get supplements, schedule, log dose, adherence query, skip/stop)
- Tracking-only disclaimer — not medical advice
- Migration: `supplement_tracking_migration.sql`

### Workout Partners
- Mutual partner linking (invite by email, accept), per-partner share level (summary vs full), pause/end
- Partner hub (`/partner`) and per-partner dashboards with weekly stats, streaks and one-tap encouragement pushes
- Send workout templates and saved meals to a partner; shared-items inbox with one-tap save
- Evening streak-at-risk partner nudges
- **Group challenges** (2–8 members) with an anonymous-by-default leaderboard
- Existing email-only accountability partners keep working unchanged
- Migration: `partner_migration.sql`

### Wear OS Companion App
- Standalone Wear OS app (built for Galaxy Watch Ultra) paired via a short code in Settings → **Pair a Device** (only a SHA-256 hash of the device key leaves the watch)
- Today screen with calorie/protein rings, readiness line and next workout
- **Live workout sessions**: per-set reps/weight steppers with crown control, rest-timer ring with haptics, live heart rate (avg/max saved), half-pound (2.5 lb) steps, crash-proof drafts that resume after the app is killed
- **Voice food logging** with in-app speech capture and a confirmation card; **voice set logging** ("185 for 8")
- Morning check-in on the watch
- Tile with dual rings and one-tap Food / Lift actions; calories-remaining and shortcut watch-face complications

### Progressive Overload Suggestions
- Templates and scheduled workouts now carry last weight/reps and a suggested weight (double progression over 90 days: hit the top of the rep range on every set → +5 lb)

### AI Coach MCP Tools
- New MCP tools so an AI coach can push training plans, not just log activity: `save_workout_template` (upsert by name, with a shortened `fallback_exercises` version), `get_workout_templates`, `schedule_workout` (single date or recurring weekday pattern, capped at 90 days), `get_schedule` (derived planned / completed / missed / skipped statuses), `update_scheduled_workout` (move date, swap template, switch to fallback, skip with reason)
- `log_workout` extended with strength logging (`exercises` with per-set reps and weight) and automatic completion of the day's scheduled entry
- Coach-scheduled workouts use the existing `scheduled_workouts` / `workout_templates` tables, so they appear on the dashboard and Schedule page with no UI changes
- Migration: `coach_scheduling_migration.sql` (template fallbacks, skip reasons, fallback flag on scheduled entries)
- Meal-planning counterpart: `save_meal` (upsert by name), `get_meals`, `plan_meal` (saved meal or ad-hoc, single date or recurring, capped at 90 days, configurable meal slots), `get_meal_plan` (per-day entries plus planned-vs-logged macro totals), `update_planned_meal` (move, swap meal, skip with reason)
- `log_food` extended with `planned_meal_id` (copies plan macros as defaults, any field can be overridden with what was actually eaten, marks the entry logged) and a new `log_planned_meal` convenience tool for one-call "ate what I planned"
- Planned meals never count toward `get_daily_logs` totals until logged — no double counting
- New dedicated tables `mcp_meals` / `planned_meals` (kept separate from the existing pantry/AI-meal-generator tables, which model an unrelated feature)
- Dashboard: new "Today's meal plan" card showing today's planned meals with slot/time and a one-tap "Log as planned" action (hidden entirely on days with no coach plan)
- Migration: `coach_meal_planning_migration.sql`
- Tool reference: `docs/mcp-tools.md`
- Coach-planned meals also appear in the Meal Planner page
- Scheduled entries link to the in-app workout session that completed them
- "Today" defaults now resolve in the user's timezone (evening logs no longer land on tomorrow)

### Progress Photos
- Choose existing photos from the gallery (not just the camera); uploads are downscaled and re-encoded to JPEG (handles iPhone HEIC)

### Accessibility & Polish
- Error cards with retry on every page (network failures no longer look like empty data)
- Accessible modal dialogs (focus trap, Escape, screen-reader semantics), larger gym-friendly tap targets, numeric keyboards on number fields
- WCAG AA contrast for muted text in both themes; emoji icons replaced with consistent icons
- Deep-linkable tabs on Schedule, Eat and Trends (`?tab=`)

### Privacy & Security
- Public privacy policy at `/privacy` (incl. Health Connect Limited Use and AI-processing disclosure)
- All AI API routes now require authentication

### Fixes
- Native voice logging now works in the Android app (uses the native speech recognizer)
- Food portion quantities are respected in every daily-total calculation; voice logging estimates one typical serving rather than a whole package
- Multi-device food-log clobbering fixed with merge-safe writes (a stale phone screen can no longer wipe items logged on the watch)
- `get_workouts` returned strength history without sets

---

## [2.0.0] — 2026-05-24

### Native iOS & Android Apps
- Published iOS app via Capacitor with App Store–ready signing and splash screen
- Published Android app to the Play Store with FCM push notifications
- Native haptic feedback throughout the app
- Swipe-back navigation on iOS
- App icon: gold heart on navy background

### Calendar Feed (iCal)
- Subscribable `webcal://` calendar feed of scheduled workouts
- Works with Apple Calendar, Google Calendar, and any iCal-compatible app
- Copy-URL button in Settings → Workout Calendar
- Per-workout duration carried into iCal events
- Program sessions included alongside ad-hoc workouts

### Workout Scheduling & Notifications
- "Remind Me" picker on the Schedule Workout modal (0 / 5 / 15 / 30 / 60 min / 1 day before)
- FCM push notifications fire at the configured lead time
- Timezone-aware: times stored in user's local timezone and converted to UTC for delivery
- Time picker on the reschedule modal; selected time shown on workout cards
- Default scheduled time is noon instead of 9 am

### Dark / Light / System Theme
- Three-way toggle (Light / System / Dark) in Settings → Customisation
- Stored in `localStorage`; applied before first paint to prevent flash
- Full dark-mode token coverage across all pages and components

### Onboarding Flow
- First-launch modal collects name, date of birth, height, weight, and fitness goal
- Data saved to `user_settings` and used to personalise AI coaching
- Home screen greeting pulls from `display_name` (falls back to auth metadata / email prefix)

---

## [1.5.0] — 2026-05-22

### 12-Week AI Training Programs
- AI generates a periodised 12-week plan tailored to your goal, schedule, and equipment
- Phases: Accumulation → Intensification → Peaking
- Full program review before activation; AI editing via natural language
- Calendar integration: sessions shown color-coded by type (strength / cardio / mobility)
- Workout logger pre-loads exercises with 1RM-derived target weights (Epley formula)
- Session auto-completes on save; stores 1RM estimates
- PR toast notifications (>3 % gain on any lift)
- Skip session with optional cascade (shift all future sessions +1 day)
- Reschedule individual sessions with a date picker
- Progress analytics: 12-week adherence dot grid on the program card
- Pause / resume / delete programs from the Programs hub

---

## [1.4.0] — 2026-05-21

### Health Integrations
- **Strava**: OAuth connection + automatic activity sync; Sync button on Workout page
- **Withings**: OAuth + full body-composition sync (weight, fat %, muscle mass, bone mass); Sync button on Body tab; Withings data shown on Trends page
- **Oura**: OAuth + readiness / activity sync
- All integrations consolidated in Settings → Health Integrations
- lbs / kg unit toggle in Profile and on the Body Metrics page (preference persisted to Supabase)

### Accountability Partners
- Add partners by name and email in Settings → Accountability
- Send weekly summary email to any partner (via Resend)

---

## [1.3.0] — 2026-05-21

### AI Nutrition Planner
- `/nutrition` page with Today / This Week / Pantry tabs
- Pantry management: add items with category, prep time, and macros
- AI-generated meal plans using pantry contents and prep-time constraints
- Per-meal regeneration; weekly plan view with day navigation
- Log planned meals directly to the daily food diary

### Smart Pantry Population
- Scan a photo of groceries to auto-populate pantry items
- Dictate pantry additions by voice

---

## [1.2.0] — 2026-05-21

### Saved Meals
- Save any multi-food selection as a named meal in the Nutrition tab
- Re-log saved meals with one tap

### AI Coach Persistence
- Coach conversation history stored in Supabase (with `localStorage` fallback)
- History survives across devices and sessions

### Body Metrics Tab
- Replaced Stats tab in the bottom nav with a dedicated Body Metrics view
- Progress photos: upload and compare over time (Supabase Storage bucket)
- Weight history chart with metric / imperial toggle

---

## [1.1.0] — 2026-05-20

### Workout Builder
- Workout builder with active session tracker
- AI Coach can build and save workouts from natural language
- Real-time set / rep logging during a session
- Rest timer with configurable duration
- Barcode scanner for food logging

### AI Weekly Insights
- Weekly analysis with AI commentary on nutrition, movement, alcohol, and sleep trends
- Accessible from the dashboard

### Feature Tutorial
- First-run guided tour of app features; re-launchable via `?tutorial=true`

---

## [1.0.0] — 2026-05-19

### Initial Release
- Daily log: food (calories, protein, carbs, fat, alcohol), movement, sleep, habits
- Voice logging and camera-based meal recognition
- Smart Coach: contextual daily tips based on recent logs
- Streak tracking
- Gamification: XP, levels, badges, Trophy Case, shareable level cards
- Trends charts for weight, nutrition, and activity
- Settings: nutrition targets, habits, equipment, notification preferences
