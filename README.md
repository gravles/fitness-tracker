# Kinetic (formerly Life Logger)

A personal fitness and nutrition tracker with AI coaching, native iOS/Android apps, and deep health integrations.

## Features

**Daily Logging**
- **Eat** tab food logger with calories, macros (protein / carbs / fat), and alcohol
- Capture by voice, photo, barcode, typing, favourites, or a restaurant menu scan (photo or PDF)
- Merge-safe logging across phone, watch, and web — devices never overwrite each other
- Movement, sleep, and custom habit tracking
- Autosave with live macro status bar

**AI Coaching**
- Smart Coach: context-aware daily tips based on recent logs
- AI Weekly Analysis: narrative breakdown of nutrition, movement, and trends
- AI-generated and editable 12-week training programs
- AI Nutrition Planner: generates meal plans from your pantry (Eat → Plan)
- Readiness score (0–100) with a training recommendation, fed by a morning check-in (sleep, energy, drinks), tracked sleep, resting heart rate, and training load
- MCP connector so an AI coach can push workout plans, meal plans, and supplement schedules — see [docs/mcp-tools.md](./docs/mcp-tools.md)

**Workout Tracking**
- Active workout logger with real-time set / rep tracking and rest timer
- AI Coach builds and saves workouts from natural language
- Schedule workouts on a calendar with per-session reminders
- 1RM estimation (Epley), PR notifications, and progress analytics
- Progressive-overload weight suggestions from your recent sets

**Supplements & Medications**
- Catalogue, recurring and multi-dose schedules, per-dose push reminders
- Today / My Stack / History views with adherence % (tracking only, never dosing advice)

**Workout Partners**
- Mutual partner linking with summary or full sharing, weekly stats, streaks, and encouragement nudges
- Send workout templates, saved meals, logged meals, and activities to a partner — they log them in one tap
- Group challenges (2–8 members) with leaderboards
- Email-only accountability partners with weekly summaries

**Health Integrations**
- Strava: automatic activity sync
- Withings: body-composition sync (weight, fat %, muscle, bone)
- Oura: readiness and activity sync
- Health Connect (Android): sleep sessions, steps, and resting heart rate

**Calendar Feed**
- Subscribe to a personal `webcal://` URL in Apple Calendar, Google Calendar, or any iCal app
- All scheduled workouts and program sessions shown with duration

**Body Metrics & Progress**
- Weight history chart (lbs or kg), with a resettable starting weight in Settings → My Targets
- Progress photos with before/after comparison
- Withings body-composition overlaid on trends

**Gamification**
- XP system, levels, badges, and a Trophy Case
- Shareable level-achievement cards
- Streak tracking

**Native Apps**
- iOS (App Store) and Android (Play Store) via Capacitor
- FCM push notifications for reminders
- Native haptics, swipe-back navigation on iOS, native voice logging
- Wear OS companion (`android/wear/`): live workout sessions with heart rate, voice food and set logging, Today tile and watch-face complications, paired from Settings → Pair a Device

**Customisation**
- Light / System / Dark theme
- Custom nutrition targets, habits list, available equipment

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

See [CHANGELOG.md](./CHANGELOG.md) for the full version history.
