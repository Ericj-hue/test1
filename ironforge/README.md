# IRONFORGE

Powerlifting tracker, performance lab, coach and competition planner. Your strength. Your legacy.
Expo SDK 58 (iOS, Android, web), TypeScript. Works fully offline; accounts and community are optional.

This folder is separate from the snooker app in the repository root, which is unchanged.

## Run it

```bash
npm install
```

```bash
npm run web
```

For accounts, sync and community on your own computer, also run the local backend (real Postgres, no sign-up needed)
and create `.env.local` with `EXPO_PUBLIC_SUPABASE_URL=http://localhost:54321` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=local-development`:

```bash
npm run backend
```

Check it:

```bash
npm test
```

```bash
npm run typecheck
```

```bash
npm run lint
```

## Put it online

1. Create a [Supabase](https://supabase.com) project. Paste `supabase/schema.sql` into the SQL Editor and run it.
2. Put the project URL and publishable key in `.env.local` (see `.env.example`). Never put a secret key in the app.
3. Cloud coach (optional): `supabase functions deploy coach`, then `supabase secrets set ANTHROPIC_API_KEY=...`.
   Without it the on-device coach answers everything.
4. Set up custom SMTP in Supabase so confirmation emails arrive.
5. `npm run build:web` writes an installable, offline-capable site to `dist`. `eas build` makes the phone apps
   (run `eas init` first, and change the identifiers in `app.json` to ones you own).

## How it is built

- `src/engine`: pure calculations. Records, estimates, scores, analytics, programming, competition rules, XP, coach. Unit-tested.
- `src/store`: offline-first data. One saved record per key, written immediately; queued sync, newest change wins.
- `supabase`: schema, row-level security, sync and community functions, the Claude coach function.
- `src/app`: screens (Expo Router). `src/components`: design system, charts, celebration, 3D avatar, video.
- `scripts/art`: the Blender/Python code that rendered every picture and exported the avatar. No stock or third-party photographs.
  Bodies come from the CC0 [MakeHuman](https://github.com/makehumancommunity/makehuman) base mesh.
- `scripts/e2e.js`: browser test of the main flows.

Decisions worth knowing:

- **Records are worked out from the log**, never stored, so editing or deleting an old set corrects everything after it.
  The first entry for a lift is a baseline. Warm-ups, misses and sets over 10 reps never set records.
- **Tested and estimated are separate.** Estimates stop at 12 reps and say how reliable they are. Trends leave out deloads and easy days.
- **Formulas**: Epley, Brzycki, Lombardi or your own; DOTS, Wilks, Wilks-2, IPF GL. Coefficients match OpenPowerlifting's published
  source and its test values (checked December 2026). IPF classes are from the 2026 rulebook; other class sets are common ones to check and edit.
- **The sample athlete** lives in its own storage area, is labelled on every screen, and never mixes with real data.
- **Streaks count weeks**, allow an easy week, and daily XP is capped, so overtraining never pays.

## Limits

- The cloud coach needs your Anthropic key on the server. It has not been run against the live API.
- Automatic bar tracking runs in the web version only: phones do not give apps the video frames. It is an estimate.
- Browsers cannot send reminders while closed; reminders need the phone app. On Android they need a development or store build, not Expo Go.
- Leaderboard lifts are self-logged. They are calculated on the server, but nobody judged them.
- No food database is connected.
- In the browser, log storage is limited by the browser (about 5 MB, several years of training); videos are kept separately.
