# Changelog

All notable changes to Kinetic (formerly Life Logger) are documented here.

## [Unreleased]

_Nothing yet._

## [3.0.0] — 2026-11-30 — "Kinetic"

Covers everything merged since 2.0.0 (commits `e481bf4..143de2b`). Android shipped part of this as store build 2.3/2.4 in July. The in-app What's New splash is bumped to 3.0 for this release.

### Kinetic Redesign & Rebrand
- App renamed **Life Logger → Kinetic**: new K logomark, metadata, manifest, app name, icons and splash screens
- New design language: Sora + Inter type, deep-navy / gold / blue palette, flat surfaces, chart tokens, animated rings and count-up numbers (respects reduced motion)
- Floating glass pill nav (Home / Workout / Eat / Trends) with a context-aware gold **+** button that opens a quick-capture sheet (voice, photo, barcode, type, favorites, workout)
- Bento Home: nutrition rings, weight and movement sparklines, habit strip, coach banner, wellness check-in. XP and levels moved behind a toggle in More
- **Eat** (`/nutrition`) is now the food logger: inline capture, a timeline with skippable planned meals, date/time editing with a live macro preview, and a day-details card. Meal Planner moved to `/nutrition/planner` (the "Plan" pill)
- New **More** hub for Coach, Programs, Meal Planner, Progress Photos, Body Metrics, Supplements, History, Partners, Settings and Help
- `/log` is folded into the tabs. Old deep links redirect. Schedule, Eat and Trends tabs can be linked with `?tab=`
- Active workout restyle: set pills, ghost values from the last session, a rest bar and a log-set button
- Accessibility pass: shared accessible `Modal` (focus trap, Escape, scroll lock), WCAG AA contrast in both themes, 44px set toggles, numeric keyboards on number fields, error cards with retry instead of silent empty states

### Readiness Score & Morning Check-in
- 0–100 readiness score built only from data you log, so no wearable is required: sleep, yesterday's energy, alcohol, acute:chronic training load, and resting heart rate when available. Bands: primed / ready / steady / recovery, each with a training recommendation and a per-factor "Why?" breakdown
- First dashboard visit of the day opens a morning check-in (sleep and energy 1–5, drinks last night). It can be skipped for the day
- Dashboard readiness card. The same score is exposed as the `get_readiness` MCP tool and appears on the watch

### Android: Health Connect
- Sleep sync (stage minutes, dated to the day you woke up) via a native Health Connect plugin. Tracked sleep replaces the manual rating in readiness when present
- Daily steps and resting heart rate sync. Resting HR is compared against your 28-day baseline for readiness
- Settings → Health Connect card (Android app only) with connect and "sync now"

### Wear OS Companion App
- Standalone Wear OS app paired through a short code (Settings → **Pair a Device**). The watch generates its key locally, and only a hash ever leaves the device
- Today screen with calorie and protein rings, the next workout, and readiness
- Live workout sessions: per-set steppers with crown support, haptics, a full-screen rest timer, heart-rate capture (avg/max saved), 2.5 lb steps, and crash-proof drafts that resume after the app is killed
- Voice set logging ("185 for 8") and voice food logging with an in-app speech UI and a confirmation card
- Morning check-in from the wrist
- Tile with calorie and protein rings plus one-tap **food** / **lift** actions. Watch-face complications for calories remaining and food/lift shortcuts

### Workout Partners
- Invite a partner by email (mutual accept). Each person picks a share level (summary or full) and can pause or end the partnership
- Partner dashboard with weekly stats and streak, one-tap encouragement pushes, and an evening streak-at-risk nudge
- Group challenges for 2–8 people with an anonymous-by-default leaderboard
- Send workout templates and saved meals to a partner
- **Share meals and activities you did together**: "Share with partner" on logged food and workouts, "Did this with…" chips when logging a workout, and an "Eating with" toggle on the Eat capture bar. The recipient taps **Log it**, adjusts portion or duration, and it lands on the right day. Heart rate, calories burned and Strava IDs are never copied
- Migrations: `partner_migration.sql`, `partner_log_share_migration.sql`

### Supplements & Medication Tracking
- `/supplements` page with Today / My Stack / History tabs, schedules (including several times a day), adherence %, and a dashboard "Today's doses" card
- Per-dose push reminders and as-needed (PRN) logging
- Six MCP coach tools to manage the stack. This is a tracking tool only, not medical advice
- Migration: `supplement_tracking_migration.sql`

### Claude AI Connector (MCP)
- Per-account connector: generate an API key in Settings → **Claude AI Connector** and add Kinetic to Claude. It can read your logs, workouts, body metrics and profile, and log food, workouts and daily data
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
- Progressive-overload suggestions: templates and schedule entries carry the last weight and reps plus a suggested next weight (double progression over 90 days)
- Dates default to *your* timezone instead of the server's, so evening logs no longer land on tomorrow
- Full tool reference: `docs/mcp-tools.md`

### Food Logging
- **PDF menus**: the menu scanner accepts an uploaded PDF (up to 3 MB) as well as a photo
- Food photo scanning is more reliable: images are compressed before upload, there is a 30s timeout, and failures show clear errors. Take Photo and Gallery are separate buttons
- Portion quantities are respected in every daily total, including watch and connector logs. Voice logging estimates one typical serving rather than a whole package
- Saved Meals tab in the food selector
- Coach-planned meals appear in Meal Planner (Today "Coach Plan" section and Week view) with one-tap "Log as planned"

### Workouts
- Every set autosaves as you go. Completed workouts can be reopened and edited set by set. Individual sets can be deleted
- Finishing a workout started from the schedule now marks that scheduled entry complete, so it no longer shows as missed

### Language
- English / French toggle (Settings → Customisation), including AI coach responses

### Settings & Profile
- **Starting weight** card in Settings → My Targets: view, correct or remove your first weigh-in. Includes a one-tap fix for users affected by the onboarding kg bug (below)
- Streak type picker (any activity / workout / nutrition)
- Progress photos can be picked from the gallery and are compressed before upload (HEIC-safe)
- Public privacy policy at `/privacy`

### Fixes
- Multi-device food-log safety: a three-way merge stops a stale phone or browser tab from wiping food logged on another device
- Onboarding saved the first weigh-in in kg while the rest of the app uses lbs, which skewed weight trends. It now saves lbs
- Eat day-details drink count now refreshes when drinks are logged elsewhere
- iOS: fixed the TestFlight black screen. Push notifications now go directly through APNs in production
- AI Weekly Analysis no longer times out or returns empty results. It has a retry button
- Smart reminder skip for users who have already logged today. XP bar uses the correct curve
- Fixed MCP `get_workouts` returning strength history without sets

### Security
- All AI API routes now require authentication (Supabase session or connector key)

### Developer / Release
- Android release builds fail fast when `google-services.json` is missing, which prevented a crash-on-login build
- Play release checklist: `docs/play-release-checklist.md`. Watch design doc: `docs/watch-companion-design.md`
- New migrations to run (if not already applied): `coach_scheduling_migration.sql`, `coach_meal_planning_migration.sql`, `pairing_migration.sql`, `sleep_records_migration.sql`, `timezone_migration.sql`, `partner_migration.sql`, `partner_log_share_migration.sql`, `supplement_tracking_migration.sql`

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
