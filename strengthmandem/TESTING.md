# StrengthMandem: testing report

This report covers step 8 of the build order: test every screen and calculation. It says plainly what works, what is partial, and what depends on services that are not connected.

## How it was tested

| Check | Result |
|---|---|
| `npx tsc --noEmit` | passes, 0 errors |
| `npx expo lint` | passes, 0 problems |
| `npm test` (vitest), 71 unit tests | all pass |
| Browser end-to-end tests (Playwright on the Expo web build, 390×844) | all pass, see below |
| Database security test (`supabase/tests/run.sh` on Postgres 16) | all 10 checks pass |

### Unit tests (`src/lib/__tests__`)

- **1RM formulas:** Epley, Brzycki and Lombardi against hand-computed values. Also the reliability band and the inverse (weight for reps).
- **RPE:** the RPE-to-%1RM chart, RPE↔RIR conversion, and e1RM from RPE.
- **Relative strength:** DOTS, Wilks and IPF GL checked against published coefficients.
- **Plates:** per-side loadouts, unloadable targets, and bar/collar handling.
- **Warm-up, percentages, volume and tonnage.**
- **Velocity loss:** fastest-rep and first-rep reference, and the rep at which a threshold is crossed.
- **Velocity, power and timing:** mean velocity, timing error from frame rate, and gravity-only power.
- **Load-velocity profile:**
  - It refuses too few sets, too few distinct loads, too small a load spread, and a non-negative slope.
  - It recovers a known line.
  - It reports a range for the estimated 1RM at the MVT.
- **Statistics:** regression, prediction intervals, t-critical values, Welch CI and Hedges g.
- **Analytics:** e1RM history and the family filter, trend gating, forecast gating and intervals, ACWR gating, and readiness z-scores.
- **Video measurements:** rep validation, calibration, tracked ROM and peak velocity, per-rep confidence, joint and segment angles, and bar-path summary.
- **Experiments:** report gating and the summary text.
- **Insights and AI scientist:**
  - Insights appear only with enough data.
  - The assistant answers "insufficient data" instead of making something up.
  - Questions are routed to the correct analysis.

### End-to-end tests (web build)

1. **Onboarding:** completed through the UI, then a squat session was logged through the logger. Data persisted to storage.
2. **Every screen, on 10 weeks of seeded data:** 20 sessions with device velocities, daily recovery entries, a running A/B experiment and two video analyses. All 26 routes were loaded, screenshotted and checked for page errors, console errors and `NaN` / `undefined` / `[object` text. Routes:
   - Tabs: Overview, Analyze, Science, Performance, Profile.
   - Video: workspace, compare, new.
   - VBT, Biomechanics, Calculators.
   - Exercise library: list, detail, new.
   - Experiments: list, detail, new.
   - Recovery, Assistant, Program, Settings, Report.
   - Lift detail for squat and bench.
   - Session: new and detail.
3. **Video workspace interaction** (generated test video):
   - Play and pause.
   - Frame stepping.
   - Marking a full rep (start → bottom → end); it was saved.
   - Bar tracking by tapping the video with auto-advance; points were saved with valid coordinates.
4. **AI Strength Scientist:** asked "Why did my squat velocity change?" and got a structured answer built from the seeded measurements.
5. **PDF export:** "Save as PDF" on the Reports screen opens the formatted report in a print window (the web path). On phones it uses `expo-print`, which has not been run on a device yet.
6. **Accounts and cloud backup**, against a stand-in server that imitates the Supabase endpoints the app calls:
   - A wrong password shows "Invalid login credentials".
   - Sign in, back up (20 sessions), wipe local sessions, restore: all 20 come back.
   - With automatic backup on, saving a new session uploads a backup about 8 seconds later.
   - Delete account calls `delete_my_account` and signs out; data on the device is kept.
   - With no Supabase settings, the Account screen says accounts are not configured.

### Database security test (`supabase/tests`)

The migration was applied to a local Postgres 16 with a small stand-in for Supabase's `auth` schema. Results:

1. An athlete cannot write a backup row for someone else.
2. A coach cannot read an athlete's backup before access is granted.
3. A coach cannot grant themselves access.
4. After the athlete grants access, the coach can read the backup.
5. The coach cannot change it.
6. A stranger reads nothing.
7. Signed-out users cannot read backups.
8. Signed-out users cannot call `delete_my_account`.
9. A signed-in user can delete their own account.
10. Deleting the account also removes their backup and coach grants.

### Full test pass (production web build, 8 Dec 2026)

Run against the production web build (`expo export -p web`), not the dev server.

- **Every button on every screen.** An automated crawler opened all 29 screens with sample data and again as a new user. It checked each at 360 px and 1280 px wide, pressed every control one at a time on a fresh copy of the data, then pressed the controls that appeared next. It also filled every input with normal, zero, negative, non-numeric, empty, huge and decimal values. About 2,200 presses, no errors, no "NaN"/"undefined"/"Infinity" on screen, nothing off the edge of the screen.
- **User journeys (95 checks, all pass).**
  - Onboarding.
  - Logging a session with sets, RPE and rep velocities.
  - The squat estimated 1RM appears on the lift page (160 × 5 → Epley 187).
  - Editing a session without creating a duplicate, and deleting it.
  - All 16 calculators with bad inputs; 1RM, plates and DOTS against known answers.
  - Experiments and custom exercises.
  - Library search, including no results.
  - Recovery logging, and programs from a template with "Start".
  - Switching kg/lb (92.5 kg shows 203.9 lb).
  - Export, invalid import, valid import.
  - Video import and the analysis workspace.
  - Assistant answers without a diagnosis.
  - PDF report.
  - Delete all data.
- **Random testing.** About 3,000 random taps and typed values, many steps deep, from every screen. No app errors.
- **Accessibility.** axe-core (WCAG 2 A and AA) on 24 screens: no violations after the fixes below. No colour-contrast problems.
- **Static checks.** Typecheck, lint and 71 unit tests pass. `expo-doctor` passes 18 of 20 checks; the other 2 need Expo websites this test machine can't reach. `npm audit` reports 3 moderate issues, all in Expo's build tooling (not shipped in the app); the suggested fix would downgrade Expo. No secret keys in the code, the git history or the web build.
- **Database security.** The 10 checks above were run again and all pass.

### Bugs found and fixed during testing

- **Tap position on the web.** Taps on the video, the timeline and the charts used `locationX`, which react-native-web does not provide for presses. Bar-tracking points were saved as `NaN`. Fixed with a shared `tapPoint()` helper that measures against the pressed element, plus a guard against non-finite values.
- **Nested buttons on Overview.** The "Recent lifting analysis" panel was pressable and contained pressable rows (invalid HTML on the web). The panel now has an "All" action instead.
- **Table columns** broke words mid-word ("CONDITIO N"). Columns now size to their content.
- **Report note** caused a React Native "text node in a View" error. Fixed.
- **Web warnings** from the notifications library on every page. The web build now uses a version of the reminders code without that library.
- **Chart ticks** collapsed to identical labels ("72, 72, 72") when values were close. Ticks now keep up to two decimals.
- **Experiment difference** could show "-0.00". It now shows 0.00.
- **Back and Save did nothing on a screen opened directly** (from a reminder notification, a web link or a reload), because there was no screen to go back to. They now go to a sensible screen.
- **Invalid import** showed a raw parser error ("Unexpected token 'o'…"). It now says the text isn't a StrengthMandem export.
- **Accessibility.**
  - Selectable chips didn't tell screen readers whether they were selected.
  - The video timeline slider didn't report its position and had no step actions.
  - The Overview trend chart was a button inside a tappable card.
  - Wide tables couldn't be scrolled with a keyboard.

  All fixed.

## Feature status

### Implemented (works fully on device, no external service)

- **Navigation:** five tabs (Overview, Analyze, Science, Performance, Profile), stack screens, and a modal assistant.
- **Design system:** dark laboratory theme, typography scale, SVG icon set, and charts (line, scatter with fit and band, bar, sparkline, bar path).
- **Onboarding:**
  - Athlete profile and units.
  - It finishes with guided video analysis or the overview.
- **Training log:**
  - Sessions, sets, RPE/RIR, per-rep velocities, session RPE × duration.
  - Editing and program-day prefill.
  - Tagging a session to an experiment condition.
- **Video:**
  - Record with the camera or import from the library. On native, files are copied privately into app storage.
  - Playback with frame stepping, ¼× and ½× speed, a timeline, trim and observation markers.
  - Overlay views: original, bar path, angles, combined.
  - A warning when the detected frame rate differs from the entered one.
- **Manual video measurement:**
  - Rep segmentation (start / bottom / end).
  - Calibration against a reference object.
  - Bar tracking.
  - Joint angles (3 points) and segment angles against vertical (2 points).
  - Per-rep timing, ROM, mean and peak velocity, velocity loss, and rep consistency, each with a confidence level and its reasons.
- **Video comparison:** synchronised side-by-side playback plus comparison tables.
- **VBT laboratory:**
  - Load-velocity profile with a 95% prediction band and an estimated 1RM at the MVT (with a range).
  - Configurable MVT per lift.
  - Velocity-loss thresholds.
  - Comparison against a baseline.
- **Biomechanics:**
  - Measurement-capability matrix per lift.
  - Angle history.
  - Sticking regions with variation suggestions per region.
  - Body-proportion notes. These are descriptive only.
- **Performance:**
  - e1RM history against tested maxima, and relative strength (DOTS, Wilks, IPF GL).
  - Volume, intensity and frequency.
  - Trend with R².
  - Forecast scenarios with 80% prediction intervals. These appear only with ≥6 sessions over ≥28 days.
  - Training-load review (ACWR). This needs ≥21 days.
- **Calculators (16):** 1RM, RPE, RIR, percentages, plates, warm-up, volume, tonnage, velocity loss, load-velocity, power, DOTS, Wilks, IPF GL, bodyweight trend, training max.
- **Exercise library:** about 55 lifts with mechanics, common errors, variations and applications, plus custom exercises.
- **Experiment lab:** A/B design, tagging sessions to conditions, results with a Welch 95% CI and Hedges g, a list of limitations, and closing the experiment with a conclusion.
- **Recovery and nutrition log:** sleep, soreness, energy, stress, HR/HRV, bodyweight and macros. Readiness is shown as deviation from your own 28-day baseline (needs ≥7 entries).
- **Programs:** powerlifting, PPL, upper/lower, full-body, bro split and custom templates. You can start a session from a program day.
- **Reports:** analysis, strength and experiment reports, saved as PDF or shared as HTML or Markdown.
- **App icon, Android adaptive icon, splash screen and favicon.**
- **Training reminders** (iPhone and Android): weekly local notifications on the days and time you choose. Tapping one opens the session logger. Nothing goes through a server.
- **Accounts and cloud backup** (optional, turned on by two settings):
  - Email and password sign-up and sign-in.
  - Back up now, restore, automatic backup after changes.
  - Delete the cloud backup or the whole account inside the app.
  - Database tables with row-level security. Videos are never uploaded.
- **Settings:**
  - Units, 1RM formula, velocity-loss mode and threshold, MVTs, bar and plates, default fps.
  - Dashboard widget order and visibility, and reduced motion.
  - Privacy: export all data to JSON, import, delete all videos, delete all data.
- **AI Strength Scientist:**
  - A deterministic engine on the device that answers questions about velocity, load-velocity, sticking points, depth, volume, consistency, progression and best lifts.
  - Answers use a fixed structure: observation → measurements → explanation → confidence and limitations → suggestion → follow-up.
  - Without enough data it says so.

### Partially implemented

- **Velocity from video** is computed from your own marks and calibration. It is not automatic. Accuracy depends on frame rate, camera angle and how precisely the marks are placed; the app shows the timing error (1 frame ÷ duration).
- **Body-proportion analysis** stores anthropometrics and describes typical effects. It makes no predictive model claims.
- **Subscription tiers** (Free, Pro, Research) exist as configuration only, and every feature is currently unlocked. No billing is connected.
- **Videos on the web** stay available only until the page is reloaded, because browsers give no persistent file path. Native platforms keep them in app storage.

### Needs an external service or model (shown honestly in the UI as not available)

| Feature | What is needed |
|---|---|
| Automatic pose estimation / skeleton overlay | An on-device pose model (e.g. MediaPipe / MoveNet via a native module) and a development build |
| Automatic bar detection, tracking and rep detection | A trained object-detection / tracking model |
| 3D joint angles | Multiple cameras or a validated 3D pose model |
| Language-model assistant | A server-side LLM endpoint. API keys must not ship in the app, so this needs a backend proxy |
| Accounts and cloud backup switched on | A Supabase project: apply `supabase/migrations`, then set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_KEY` (see `.env.example`). The code is built and tested against a stand-in server, not a live project |
| Coach workspace | The database rules for coach access exist and are tested. The screens to invite a coach and view an athlete are not built |
| Wearables / VBT device sync | Vendor SDKs or HealthKit / Health Connect integration |
| Payments | RevenueCat or App Store / Play billing |

## Not yet tested on a phone

Everything above was tested in a web browser. These parts only run on iPhone or Android, so they still need a check on a real device or simulator:
- Recording from the camera and saving videos privately on the phone.
- PDF export through `expo-print`.
- Reminder notifications and their permission prompt.
- The app icon and splash screen. These only show fully in a store or preview build, not in Expo Go.

## Known limitations

- All analysis is 2D, from a single camera.
- Forecasts are linear extrapolations of the athlete's own data, shown with prediction intervals. They are not physiological models.
- Readiness and load ratios are descriptive. They are not injury predictions.
