# Changelog

All notable changes to Kinetic (formerly Life Logger) are documented here.

<!-- changelog-routine: last reviewed commit 143de2b (2026-12-14). The scheduled changelog routine reviews commits after this one. -->

## [Unreleased]

### Partner Log Sharing
- Send a logged meal or activity to a workout partner; they copy it into their own log instead of re-entering it
- Share after the fact: "Share with partner" on food in the Eat timeline, and a share button on logged workouts (Eat timeline and Workout hub)
- Tag while logging: "Did this with…" partner chips on the custom workout form, and an "Eating with" toggle on the Eat capture bar that shares everything logged while it is on
- Inbox "Log it" review step: pick your own portion for meals; set your own duration / calories for activities, with a warning if a same-kind workout (e.g. from Strava) is already logged that day
- Activity shares carry type, duration, intensity, distance, elevation and notes only — heart rate, calories burned and Strava ids stay with the sender
- Migration: `partner_log_share_migration.sql` (without it, sharing these types shows a "not enabled on the server yet" message)

### Menu Scanner: PDF Upload
- New "Upload PDF Menu" button on the menu scanner's camera step (PDF only, max 3 MB); PDFs are read by the AI as documents

### Starting Weight Reset
- Settings → My Targets has a Starting weight card showing your first weigh-in, with a reset (in your unit) or remove option
- One-tap fix offered when the first weigh-in looks like it was saved in kg by mistake

### Fixes
- Onboarding saved the first weigh-in in kg while the rest of the app uses lbs, skewing weight trends (a 180 lb entry became 81.6) — now saved in lbs
- Eat day-details drink count no longer goes stale when drinks are added elsewhere (voice, morning check-in, another device)

---

## [2.4.0] — 2026-07-22

### Kinetic Redesign
- Rebrand Life Logger → **Kinetic**: new K logomark, app name, metadata and manifest
- Floating glass pill navigation with a context-aware gold capture button and capture sheet
- Bento Home: nutrition rings, weight / movement sparklines, habit strip, coach banner, wellness check-in (XP moved behind a toggle in More)
- **Eat** (`/nutrition`) is now the food logger: inline voice / snap / barcode / type / menu / favorites capture, a timeline with skippable planned meals, date / time editing with proportional macro preview, and a day-details card
- Meal Planner moved to `/nutrition/planner` ("Plan" pill in the Eat header); coach-planned meals appear in its Today and Week views with one-tap "Log as planned"
- Workout hub and active session restyled: set pills, ghost values, rest bar, log-set button
- `/log` dissolved into the tabs (old deep links redirect); new **More** hub for Coach, Programs, Progress, Metrics, History, Partners, Settings and Help
- Native voice logging on Android and iOS via the native speech recognizer (the WebView speech API never worked on Android) — requires the new app build
- Withings sync button in the Trends header

### Readiness Score & Morning Check-in
- 0–100 readiness from your own logs — sleep, yesterday's energy, alcohol, and acute:chronic training load — labelled primed / ready / steady / recovery with a training recommendation and a "why?" breakdown
- First Home visit of the day opens a quick check-in (sleep, energy, drinks last night); skippable once per day
- Tracked sleep from Health Connect overrides the manual sleep rating; resting heart rate vs your 28-day baseline adjusts the score
- `get_readiness` MCP tool

### Supplement & Medication Tracking
- New Supplements page (Today / My Stack / History with adherence %), Home "Today's doses" card, add / edit modal with a schedule builder
- Multi-dose days, recurring schedules, per-dose push reminders, ad-hoc / as-needed logging
- Six coach MCP tools (`save_supplement`, `get_supplements`, `schedule_supplement`, `log_supplement`, `get_supplement_schedule`, `update_scheduled_supplement`); tracking only — the coach never suggests doses
- Migration: `supplement_tracking_migration.sql`

### Workout Partners
- Invite a partner by email with mutual accept; choose what you share (summary vs full); pause or end anytime
- Partner hub and per-partner dashboard: weekly stats, streak, one-tap encouragement nudges, shared-items inbox
- Send workout templates and saved meals to a partner
- Group challenges for 2–8 people with an anonymous-by-default leaderboard
- Evening streak-at-risk nudge from your partner
- Migration: `partner_migration.sql`

### Health Connect (Android)
- Sleep sessions (with stage minutes), daily steps and resting heart rate synced on app open
- Settings card to connect and sync now; steps shown on the readiness card
- Public privacy policy at `/privacy`, including the Health Connect Limited Use statement

### Wear OS Companion App
- Pair a watch from Settings → Pair a Device with a short code (the device key never leaves the watch)
- Today screen with calorie and protein rings, remaining macros, readiness, and next workout
- Live workout sessions: per-set reps / weight with crown control, rest countdown with haptics, live heart rate, progressive-overload weight suggestions, crash-proof resume, 2.5 lb steps, and voice set logging ("185 for 8")
- Voice food logging with an in-app listening UI and a confirmation card
- Morning check-in on the watch
- Tile with dual rings and one-tap food / lift actions; calories-remaining and shortcut watch-face complications

### AI Coach MCP Tools — Progressive Overload
- `get_workout_templates` and `get_schedule` include last weight / reps and a suggested next weight (double progression over 90 days)
- "Today" defaults now resolve in your own timezone — evening logs no longer land on tomorrow

### AI Coach MCP Tools — Training & Meal Plans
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

### Other Improvements
- Progress photos can be picked from the gallery, with automatic compression (HEIC-safe)
- Accessible modals (focus trap, Escape, screen-reader semantics), larger gym-friendly tap targets, WCAG AA contrast in both themes
- Pages show a retryable error card on network failure instead of looking empty
- Workouts started from the schedule now mark the scheduled entry complete

### Fixes & Security
- Food logs from multiple devices (phone + watch) are merged instead of overwriting each other
- Portion quantities are respected in every daily total; voice logging estimates one serving, not a whole package
- All AI endpoints now require authentication
- `get_workouts` returned strength sessions without their sets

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
