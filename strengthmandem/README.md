# StrengthMandem

A sports-science strength app: record or import lifting video, measure reps, bar path and joint angles, and analyse strength, velocity and training load with the uncertainty shown. It has no gamification.

Built with Expo SDK 58, Expo Router, React Native, TypeScript and zustand. It runs on iOS, Android and the web.

## Run it

```bash
cd strengthmandem
npm install
npx expo start        # press i / a / w for iOS, Android, web
```

The app uses `expo-video` and `expo-image-picker`, which are included in Expo Go for SDK 58. You only need a development build if you add other native modules later. `expo-print` and local notifications also work in Expo Go.

### Optional: accounts and cloud backup

Accounts are off by default. To turn them on:
1. Create a Supabase project.
2. Run `supabase/migrations/20261207000000_cloud_backup.sql` on it.
3. Copy `.env.example` to `.env` and fill in the project URL and its **publishable** key.
4. Restart `npx expo start`.

Never put a service-role (secret) key in the app. Row-level security protects each user's data. `supabase/tests/run.sh` tests those rules on a local Postgres.

Checks:

```bash
npx tsc --noEmit
npx expo lint
npm test              # vitest: strength, VBT, stats, analytics, video and assistant logic
```

## Structure

```
src/app/          Expo Router screens
  (tabs)/         Overview · Analyze · Science · Performance · Profile
  video/          new (record/import), [id] (analysis workspace), compare
  session/        new (logger), [id]
  experiments/    list, new, [id]
  exercises/      library, detail, custom exercise
  lift/[family]   squat / bench / deadlift detail
  vbt, biomechanics, calculators, recovery, program, report, settings, assistant, onboarding
src/lib/          Pure, tested calculation code (no React)
  strength.ts     1RM formulas, RPE chart, DOTS / Wilks / IPF GL, plates, warm-ups
  vbt.ts          velocity loss, load-velocity profile, MVT, power
  stats.ts        regression, prediction intervals, Welch CI, Hedges g
  analytics.ts    e1RM history, trend, forecast, volume, ACWR, readiness
  video.ts        rep metrics from marks, calibration, bar path, joint angles
  insights.ts     overview insights (only when the data supports them)
  experiments.ts  A/B experiment reports
  scientist.ts    the on-device "AI Strength Scientist" question engine
  report.ts       Markdown / HTML reports
src/data/         Exercise library (about 55 lifts), subscription tier configuration
src/store/        zustand store persisted with AsyncStorage (all weights in kg)
src/components/   UI kit, SVG charts, icons, exercise picker
src/services/     private video storage, PDF/file export, reminders, accounts and cloud backup, dialogs
supabase/         database migration (row-level security) and its tests
```

## Principles the code follows

- **Never invent a measurement.** Every number comes from data the athlete logged or marks they placed on a video. When there is not enough data, the screen says what is missing.
- **Estimates are labelled.** Each estimate carries an `ESTIMATE` tag, a confidence badge, or a range or prediction interval.
- **No diagnosis.** Biomechanics and AI text describe movement. They never assess injuries.
- **Private by default.** On native, videos are copied into the app's document directory and are never uploaded. Cloud backup is optional, holds logs and measurements only, and can be deleted along with the account from inside the app.
- **Your data stays yours.** You can export everything to JSON, import it again, or delete it. No tier locks access to your own data.

See [TESTING.md](./TESTING.md) for what is fully implemented, what is partial, and what needs external services.
