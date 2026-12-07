# Kinetic (formerly Life Logger)

A personal fitness and nutrition tracker with AI coaching, native iOS/Android apps, and deep health integrations.

## Features

**Daily Logging**
- Eat tab food logger: voice, photo, barcode, typed, favorites and restaurant menu (photo or PDF) capture
- Calories, macros (protein / carbs / fat), alcohol, with adjustable portion quantities
- Movement, sleep, and custom habit tracking
- Merge-safe autosave across phone, web and watch

**Readiness & Recovery**
- 0–100 readiness score from sleep, energy, alcohol and training load, with a "why?" breakdown
- Morning check-in (sleep, energy, drinks last night)
- Android Health Connect sync: sleep sessions, steps, resting heart rate

**Supplements & Medications**
- Stack management with recurring / multi-time / as-needed schedules
- Per-dose push reminders and adherence history

**AI Coaching**
- Smart Coach: context-aware daily tips based on recent logs
- AI Weekly Analysis: narrative breakdown of nutrition, movement, and trends
- AI-generated and editable 12-week training programs
- AI Nutrition Planner: generates meal plans from your pantry

**Workout Tracking**
- Active workout logger with real-time set / rep tracking and rest timer
- AI Coach builds and saves workouts from natural language
- Schedule workouts on a calendar with per-session reminders
- 1RM estimation (Epley), PR notifications, and progress analytics
- Progressive-overload weight suggestions from your last sessions

**Wear OS Companion**
- Live workout sessions with heart rate, rest timer and voice set logging
- Voice food logging, morning check-in, tile and watch-face complications
- Short-code pairing from Settings → Pair a Device (see `android/wear/README.md`)

**Workout Partners**
- Mutual partner linking with summary/full share levels, nudges and streak alerts
- Share templates, saved meals, eaten meals and completed activities — partners log them with one tap
- Group challenges (2–8 members) with leaderboards

**Health Integrations**
- Strava: automatic activity sync
- Withings: body-composition sync (weight, fat %, muscle, bone)
- Oura: readiness and activity sync
- Android Health Connect: sleep, steps, resting heart rate

**Calendar Feed**
- Subscribe to a personal `webcal://` URL in Apple Calendar, Google Calendar, or any iCal app
- All scheduled workouts and program sessions shown with duration

**Body Metrics & Progress**
- Weight history chart (lbs or kg), with a resettable starting weight
- Progress photos with before/after comparison
- Withings body-composition overlaid on trends

**Gamification**
- XP system, levels, badges, and a Trophy Case
- Shareable level-achievement cards
- Streak tracking

**Native Apps**
- iOS (App Store) and Android (Play Store) via Capacitor
- FCM push notifications for reminders
- Native haptics, swipe-back navigation on iOS

**Customisation**
- Light / System / Dark theme
- Custom nutrition targets, habits list, available equipment
- Accountability partners with weekly email summaries

**AI Coach Connector (MCP)**
- MCP tools for logging, training plans, meal plans, supplements and readiness — see [`docs/mcp-tools.md`](./docs/mcp-tools.md)

## Tech Stack

- **Framework**: Next.js 14 (App Router)
- **Database**: Supabase (Postgres + Storage + Auth)
- **AI**: Claude (Anthropic) — coaching, meal recognition, program generation
- **Native**: Capacitor (iOS + Android), Firebase Cloud Messaging
- **Styling**: Tailwind CSS with CSS custom properties
- **Email**: Resend

## Development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Native builds

```bash
npm run cap:sync       # sync web assets to iOS/Android
npm run cap:ios        # open Xcode
npm run cap:android    # open Android Studio
```

## Environment Variables

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
ANTHROPIC_API_KEY=
RESEND_API_KEY=
STRAVA_CLIENT_ID=
STRAVA_CLIENT_SECRET=
WITHINGS_CLIENT_ID=
WITHINGS_CLIENT_SECRET=
OURA_CLIENT_ID=
OURA_CLIENT_SECRET=
NEXT_PUBLIC_APP_URL=
```

## Changelog

See [CHANGELOG.md](./CHANGELOG.md) for the full version history. Major releases also show an in-app "What's New" splash (`src/components/WhatsNewModal.tsx`).
