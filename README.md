# Kinetic (formerly Life Logger)

A personal fitness and nutrition tracker with AI coaching, native iOS/Android apps, and deep health integrations.

## Features

**Daily Logging**
- Food diary with calories, macros (protein / carbs / fat), and alcohol
- Eat tab with one capture bar: voice, photo, barcode, typed, favorites/saved meals, and menu scan (photo or PDF)
- Food timeline with editable time and portion size, plus skippable planned meals
- Movement, sleep, steps, and custom habit tracking
- Multi-device-safe autosave (three-way merge, so a stale device never wipes newer logs)

**Readiness**
- Morning check-in (sleep, energy, drinks last night)
- 0–100 readiness score from sleep, energy, alcohol, training load and resting HR, with a recommendation and a per-factor breakdown

**Supplements & Medication**
- Supplement stack with schedules, per-dose push reminders, as-needed logging and adherence history

**AI Coaching**
- Smart Coach: context-aware daily tips based on recent logs
- AI Weekly Analysis: narrative breakdown of nutrition, movement, and trends
- AI-generated and editable 12-week training programs
- AI Nutrition Planner: generates meal plans from your pantry
- Claude AI Connector (MCP): Claude can read your data, log for you, and push workout schedules, meal plans and supplement schedules. See [docs/mcp-tools.md](./docs/mcp-tools.md)
- Progressive-overload weight suggestions
- AI responses in English or French

**Workout Tracking**
- Active workout logger with real-time set / rep tracking and rest timer
- AI Coach builds and saves workouts from natural language
- Schedule workouts on a calendar with per-session reminders
- 1RM estimation (Epley), PR notifications, and progress analytics
- Per-set autosave and crash-resume. Completed workouts can be edited

**Health Integrations**
- Strava: automatic activity sync
- Withings: body-composition sync (weight, fat %, muscle, bone)
- Oura: readiness and activity sync
- Health Connect (Android): sleep sessions, steps, resting heart rate

**Wear OS Companion**
- Pairs with a short code (Settings → Pair a Device)
- Today rings, live workout sessions with heart rate, voice set and food logging, morning check-in
- Tile and watch-face complications
- See [android/wear/README.md](./android/wear/README.md) and [docs/watch-companion-design.md](./docs/watch-companion-design.md)

**Workout Partners**
- Mutual partner linking with summary or full share levels
- Partner dashboards, encouragement nudges, streak-at-risk alerts
- Group challenges (2–8 people)
- Share templates, saved meals, and meals or activities you did together, which the partner logs in one tap

**Calendar Feed**
- Subscribe to a personal `webcal://` URL in Apple Calendar, Google Calendar, or any iCal app
- All scheduled workouts and program sessions shown with duration

**Body Metrics & Progress**
- Weight history chart (lbs or kg) with a resettable starting weight
- Progress photos with before/after comparison
- Withings body-composition overlaid on trends

**Gamification**
- XP system, levels, badges, and a Trophy Case
- Shareable level-achievement cards
- Streak tracking

**Native Apps**
- iOS (App Store) and Android (Play Store) via Capacitor
- Push notifications for reminders (APNs on iOS, FCM on Android)
- Native haptics, swipe-back navigation on iOS

**Customisation**
- Light / System / Dark theme
- English / French
- Custom nutrition targets, habits list, available equipment
- Accountability partners with weekly email summaries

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
CRON_SECRET=
# Push: web push, iOS (APNs direct), Android (FCM)
NEXT_PUBLIC_VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
VAPID_EMAIL=
APNS_KEY_ID=
APNS_TEAM_ID=
APNS_BUNDLE_ID=
APNS_PRIVATE_KEY=
FIREBASE_SERVICE_ACCOUNT=
```

## Changelog

See [CHANGELOG.md](./CHANGELOG.md) for the full version history.
