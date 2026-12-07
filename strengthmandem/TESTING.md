# StrengthMandem: testing report

This report covers step 8 of the build order: test every screen and calculation. It says plainly what works, what is partial, and what depends on services that are not connected.

## How it was tested

| Check | Result |
|---|---|
| `npx tsc --noEmit` | passes, 0 errors |
| `npx expo lint` | passes, 0 problems |
| `npm test` (vitest), 71 unit tests | all pass |
| Browser end-to-end tests (Playwright on the Expo web build, 390×844) | all pass, see below |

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

### Bugs found and fixed during testing

- **Tap position on the web.** Taps on the video, the timeline and the charts used `locationX`, which react-native-web does not provide for presses. Bar-tracking points were saved as `NaN`. Fixed with a shared `tapPoint()` helper that measures against the pressed element, plus a guard against non-finite values.
- **Nested buttons on Overview.** The "Recent lifting analysis" panel was pressable and contained pressable rows (invalid HTML on the web). The panel now has an "All" action instead.
- **Table columns** broke words mid-word ("CONDITIO N"). Columns now size to their content.
- **Chart ticks** collapsed to identical labels ("72, 72, 72") when values were close. Ticks now keep up to two decimals.
- **Experiment difference** could show "-0.00". It now shows 0.00.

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
- **Reports:** analysis, strength and experiment reports. They can be shared or downloaded as HTML or Markdown.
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
| Accounts, cloud sync, coach workspace with athlete authorisation | A backend such as Supabase (auth + Postgres with row-level security) |
| Wearables / VBT device sync | Vendor SDKs or HealthKit / Health Connect integration |
| PDF export | A PDF renderer (e.g. `expo-print`). HTML and Markdown export work today |
| Reminders / notifications | `expo-notifications` and permission flow |
| Payments | RevenueCat or App Store / Play billing |

## Known limitations

- All analysis is 2D, from a single camera.
- Forecasts are linear extrapolations of the athlete's own data, shown with prediction intervals. They are not physiological models.
- Readiness and load ratios are descriptive. They are not injury predictions.
