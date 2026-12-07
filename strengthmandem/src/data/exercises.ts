/**
 * Exercise intelligence library. Text is written as general coaching knowledge;
 * it describes common practice, not individual prescriptions.
 */
import type { LiftFamily } from '@/lib/types';

export type MuscleGroup = 'chest' | 'back' | 'shoulders' | 'arms' | 'legs' | 'core';
export type Pattern = 'squat' | 'hinge' | 'horizontal-push' | 'vertical-push' | 'horizontal-pull' | 'vertical-pull' | 'lunge' | 'isolation' | 'carry';
export type Equipment = 'barbell' | 'dumbbell' | 'machine' | 'cable' | 'bodyweight' | 'other';

export interface Exercise {
  id: string;
  name: string;
  group: MuscleGroup;
  family?: LiftFamily;
  pattern: Pattern;
  equipment: Equipment;
  category: 'competition' | 'variation' | 'compound' | 'isolation';
  difficulty: 1 | 2 | 3;
  primary: string[];
  secondary: string[];
  purpose: string[];
  instructions: string[];
  mechanics: string;
  errors: string[];
  variations: string[];
  applications: string;
  /** Video analysis is supported (rep timing, bar tracking). */
  videoSupported?: boolean;
  custom?: boolean;
}

type Base = Omit<Exercise, 'id' | 'name'>;

const SQUAT: Base = {
  group: 'legs',
  family: 'squat',
  pattern: 'squat',
  equipment: 'barbell',
  category: 'variation',
  difficulty: 2,
  primary: ['Quadriceps', 'Gluteus maximus', 'Adductor magnus'],
  secondary: ['Erector spinae', 'Hamstrings', 'Calves'],
  purpose: ['strength', 'hypertrophy'],
  instructions: [
    'Set the bar in the rack at mid-chest height and brace before unracking.',
    'Take two or three steps back to a stance you can repeat every set.',
    'Descend with control, keeping the bar over mid-foot.',
    'Reach the depth you intend, then drive up with the bar on the same path.',
  ],
  mechanics:
    'Knee and hip extension against a bar on the back. Bar position changes trunk angle: a lower bar usually means more forward lean and more hip demand.',
  errors: ['Bar drifting forward of mid-foot', 'Hips rising faster than the bar out of the hole', 'Inconsistent depth between reps', 'Losing brace at the bottom'],
  variations: ['pause-squat', 'tempo-squat', 'box-squat', 'pin-squat', 'front-squat'],
  applications: 'Primary lower-body strength lift; variations target specific positions or tempo control.',
  videoSupported: true,
};

const BENCH: Base = {
  group: 'chest',
  family: 'bench',
  pattern: 'horizontal-push',
  equipment: 'barbell',
  category: 'variation',
  difficulty: 2,
  primary: ['Pectoralis major', 'Triceps brachii'],
  secondary: ['Anterior deltoid', 'Latissimus dorsi (stability)'],
  purpose: ['strength', 'hypertrophy'],
  instructions: [
    'Set the shoulder blades back and down and keep feet planted.',
    'Unrack to over the shoulders and lower the bar to a repeatable touch point.',
    'Press back toward the shoulders, finishing with elbows locked.',
  ],
  mechanics: 'Shoulder horizontal adduction and elbow extension. Grip width shifts load between chest and triceps.',
  errors: ['Changing touch point between reps', 'Elbows flaring early off the chest', 'Hips leaving the bench', 'Uneven lockout'],
  variations: ['paused-bench', 'close-grip-bench', 'spoto-press', 'larsen-press', 'incline-bench'],
  applications: 'Primary upper-body pressing strength lift.',
  videoSupported: true,
};

const DEADLIFT: Base = {
  group: 'back',
  family: 'deadlift',
  pattern: 'hinge',
  equipment: 'barbell',
  category: 'variation',
  difficulty: 2,
  primary: ['Gluteus maximus', 'Hamstrings', 'Erector spinae'],
  secondary: ['Quadriceps', 'Latissimus dorsi', 'Trapezius', 'Forearms'],
  purpose: ['strength'],
  instructions: [
    'Stand with the bar over mid-foot and grip just outside the legs.',
    'Pull the slack out of the bar and set the back before the bar leaves the floor.',
    'Push the floor away, keeping the bar close, and finish with hips and knees locked.',
  ],
  mechanics: 'Hip and knee extension from the floor. The bar should travel close to the legs in a near-vertical line.',
  errors: ['Bar drifting away from the legs', 'Hips shooting up at floor break', 'Jerking the bar off the floor', 'Hitching at lockout'],
  variations: ['paused-deadlift', 'deficit-deadlift', 'block-pull', 'romanian-deadlift', 'sumo-deadlift'],
  applications: 'Primary hinge strength lift.',
  videoSupported: true,
};

function v(id: string, name: string, base: Base, patch: Partial<Base> = {}): Exercise {
  return { id, name, ...base, ...patch };
}

function x(id: string, name: string, e: Base): Exercise {
  return { id, name, ...e };
}

export const EXERCISES: Exercise[] = [
  // Squat family
  v('high-bar-squat', 'High-bar squat', SQUAT, { category: 'competition', mechanics: SQUAT.mechanics + ' High-bar keeps the trunk more upright and the knees further forward.' }),
  v('low-bar-squat', 'Low-bar squat', SQUAT, { category: 'competition', difficulty: 3, mechanics: SQUAT.mechanics + ' Low-bar shortens the hip moment arm less than it increases trunk lean; often lets athletes move more load.' }),
  v('front-squat', 'Front squat', SQUAT, { primary: ['Quadriceps', 'Gluteus maximus'], secondary: ['Upper back', 'Core'], applications: 'Upright-trunk squat that builds quad strength and upper-back position.' }),
  v('pause-squat', 'Pause squat', SQUAT, { applications: 'Removes the stretch reflex and builds strength out of the bottom position.', purpose: ['strength', 'technique'] }),
  v('tempo-squat', 'Tempo squat', SQUAT, { applications: 'Slow eccentric for position control and time under tension.', purpose: ['technique', 'hypertrophy'] }),
  v('box-squat', 'Box squat', SQUAT, { applications: 'Standardises depth and teaches sitting back; used to train starting strength from a dead stop.' }),
  v('pin-squat', 'Pin squat', SQUAT, { applications: 'Starts from pins at a chosen height to train a specific range (e.g. initial ascent).' }),
  // Bench family
  v('competition-bench', 'Competition bench press', BENCH, { category: 'competition' }),
  v('flat-bench-press', 'Flat bench press', BENCH),
  v('close-grip-bench', 'Close-grip bench press', BENCH, { primary: ['Triceps brachii', 'Pectoralis major'], applications: 'More triceps demand; often used for lockout strength.' }),
  v('incline-bench', 'Incline bench press', BENCH, { primary: ['Upper pectoralis major', 'Anterior deltoid'], applications: 'Upper chest and shoulder pressing strength.' }),
  v('decline-bench', 'Decline bench press', BENCH, { applications: 'Shorter range; lower chest emphasis.', videoSupported: false }),
  v('paused-bench', 'Paused bench press', BENCH, { applications: 'Builds strength off the chest without the bounce.' }),
  v('spoto-press', 'Spoto press', BENCH, { applications: 'Pause 2–3 cm above the chest; trains control and the initial press.' }),
  v('larsen-press', 'Larsen press', BENCH, { applications: 'Legs off the floor; removes leg drive to stress upper-body stability.' }),
  v('dumbbell-bench-press', 'Dumbbell bench press', BENCH, { equipment: 'dumbbell', family: undefined, videoSupported: false, applications: 'Unilateral loading and greater range of motion.' }),
  // Deadlift family
  v('conventional-deadlift', 'Conventional deadlift', DEADLIFT, { category: 'competition' }),
  v('sumo-deadlift', 'Sumo deadlift', DEADLIFT, { category: 'competition', primary: ['Quadriceps', 'Adductors', 'Gluteus maximus'], mechanics: 'Wide stance shortens bar travel and keeps the trunk more upright than conventional.' }),
  v('romanian-deadlift', 'Romanian deadlift', DEADLIFT, { primary: ['Hamstrings', 'Gluteus maximus'], applications: 'Hip hinge from the top; hamstring strength and bar-close positioning.', purpose: ['hypertrophy', 'technique'] }),
  v('deficit-deadlift', 'Deficit deadlift', DEADLIFT, { applications: 'Standing on a platform lengthens the pull; used for floor-break strength.' }),
  v('block-pull', 'Block pull', DEADLIFT, { applications: 'Bar raised on blocks; trains the above-knee range and lockout with heavier loads.' }),
  v('rack-pull', 'Rack pull', DEADLIFT, { applications: 'Pulls from pins; similar purpose to block pulls.' }),
  v('paused-deadlift', 'Paused deadlift', DEADLIFT, { applications: 'Pause just off the floor or below the knee to train position at that point.' }),
  // Chest
  x('cable-fly', 'Cable fly', { group: 'chest', pattern: 'isolation', equipment: 'cable', category: 'isolation', difficulty: 1, primary: ['Pectoralis major'], secondary: ['Anterior deltoid'], purpose: ['hypertrophy'], instructions: ['Set the cables at chest height.', 'Bring the handles together in an arc with a soft elbow.', 'Control the stretch on the way back.'], mechanics: 'Horizontal adduction with constant cable tension through the range.', errors: ['Turning it into a press', 'Losing shoulder position at the stretch'], variations: ['pec-deck'], applications: 'Chest hypertrophy with little fatigue cost.' }),
  x('pec-deck', 'Pec deck', { group: 'chest', pattern: 'isolation', equipment: 'machine', category: 'isolation', difficulty: 1, primary: ['Pectoralis major'], secondary: [], purpose: ['hypertrophy'], instructions: ['Adjust the seat so handles are at chest height.', 'Squeeze the handles together and return slowly.'], mechanics: 'Machine-guided horizontal adduction.', errors: ['Seat too high or low', 'Using momentum'], variations: ['cable-fly'], applications: 'Stable chest isolation.' }),
  x('push-up', 'Push-up', { group: 'chest', pattern: 'horizontal-push', equipment: 'bodyweight', category: 'compound', difficulty: 1, primary: ['Pectoralis major', 'Triceps brachii'], secondary: ['Anterior deltoid', 'Core'], purpose: ['hypertrophy', 'endurance'], instructions: ['Hands under shoulders, body in a straight line.', 'Lower the chest to just above the floor and press back up.'], mechanics: 'Closed-chain horizontal press; the shoulder blades move freely.', errors: ['Hips sagging', 'Partial range'], variations: ['dip'], applications: 'Pressing volume without equipment.' }),
  x('dip', 'Dip', { group: 'chest', pattern: 'vertical-push', equipment: 'bodyweight', category: 'compound', difficulty: 2, primary: ['Pectoralis major', 'Triceps brachii'], secondary: ['Anterior deltoid'], purpose: ['hypertrophy', 'strength'], instructions: ['Support on the bars with elbows locked.', 'Lower until the shoulders are just below the elbows, then press up.'], mechanics: 'Shoulder extension and elbow extension under bodyweight.', errors: ['Descending deeper than the shoulders tolerate', 'Swinging'], variations: ['push-up'], applications: 'Chest and triceps strength.' }),
  // Back
  x('barbell-row', 'Barbell row', { group: 'back', pattern: 'horizontal-pull', equipment: 'barbell', category: 'compound', difficulty: 2, primary: ['Latissimus dorsi', 'Rhomboids', 'Trapezius'], secondary: ['Biceps', 'Rear deltoid', 'Erector spinae'], purpose: ['strength', 'hypertrophy'], instructions: ['Hinge to a fixed trunk angle.', 'Row the bar to the lower ribs without changing the angle.'], mechanics: 'Shoulder extension and scapular retraction with an isometric hinge.', errors: ['Standing up as the set progresses', 'Jerking the weight'], variations: ['chest-supported-row', 't-bar-row'], applications: 'Upper-back strength that supports squat and deadlift positions.' }),
  x('chest-supported-row', 'Chest-supported row', { group: 'back', pattern: 'horizontal-pull', equipment: 'dumbbell', category: 'compound', difficulty: 1, primary: ['Latissimus dorsi', 'Rhomboids', 'Trapezius'], secondary: ['Biceps', 'Rear deltoid'], purpose: ['hypertrophy'], instructions: ['Lie face down on an incline bench.', 'Row the weights without lifting the chest.'], mechanics: 'Removes the lower-back demand of rowing.', errors: ['Chest lifting off the pad'], variations: ['barbell-row'], applications: 'Upper-back volume with low fatigue.' }),
  x('lat-pulldown', 'Lat pulldown', { group: 'back', pattern: 'vertical-pull', equipment: 'cable', category: 'compound', difficulty: 1, primary: ['Latissimus dorsi'], secondary: ['Biceps', 'Teres major'], purpose: ['hypertrophy'], instructions: ['Grip slightly wider than shoulders.', 'Pull the bar to the upper chest, leaning back slightly.'], mechanics: 'Shoulder adduction and extension.', errors: ['Leaning far back', 'Pulling behind the neck'], variations: ['pull-up'], applications: 'Lat development; scalable alternative to pull-ups.' }),
  x('pull-up', 'Pull-up', { group: 'back', pattern: 'vertical-pull', equipment: 'bodyweight', category: 'compound', difficulty: 2, primary: ['Latissimus dorsi'], secondary: ['Biceps', 'Forearms'], purpose: ['strength', 'hypertrophy'], instructions: ['Hang with straight arms.', 'Pull until the chin clears the bar, then lower fully.'], mechanics: 'Bodyweight vertical pull.', errors: ['Kipping', 'Partial range'], variations: ['lat-pulldown'], applications: 'Relative upper-body pulling strength.' }),
  x('seated-cable-row', 'Seated cable row', { group: 'back', pattern: 'horizontal-pull', equipment: 'cable', category: 'compound', difficulty: 1, primary: ['Latissimus dorsi', 'Rhomboids'], secondary: ['Biceps'], purpose: ['hypertrophy'], instructions: ['Sit tall with feet braced.', 'Row the handle to the stomach and control the return.'], mechanics: 'Horizontal pull with constant cable tension.', errors: ['Rocking the trunk'], variations: ['barbell-row'], applications: 'Back volume.' }),
  x('t-bar-row', 'T-bar row', { group: 'back', pattern: 'horizontal-pull', equipment: 'barbell', category: 'compound', difficulty: 2, primary: ['Latissimus dorsi', 'Trapezius'], secondary: ['Biceps', 'Erector spinae'], purpose: ['hypertrophy', 'strength'], instructions: ['Straddle the bar and hinge.', 'Row the handle to the chest.'], mechanics: 'Landmine-style horizontal pull.', errors: ['Using leg drive'], variations: ['barbell-row'], applications: 'Heavy rowing variation.' }),
  // Shoulders
  x('overhead-press', 'Overhead press', { group: 'shoulders', pattern: 'vertical-push', equipment: 'barbell', category: 'compound', difficulty: 2, primary: ['Anterior deltoid', 'Triceps brachii'], secondary: ['Upper trapezius', 'Core'], purpose: ['strength'], instructions: ['Start with the bar on the front of the shoulders.', 'Press straight up, moving the head back then through.'], mechanics: 'Shoulder flexion and elbow extension standing.', errors: ['Excessive lean back', 'Bar path drifting forward'], variations: ['lateral-raise'], applications: 'Vertical pressing strength.', videoSupported: true }),
  x('lateral-raise', 'Lateral raise', { group: 'shoulders', pattern: 'isolation', equipment: 'dumbbell', category: 'isolation', difficulty: 1, primary: ['Lateral deltoid'], secondary: ['Upper trapezius'], purpose: ['hypertrophy'], instructions: ['Raise the weights out to the side to shoulder height.', 'Lower under control.'], mechanics: 'Shoulder abduction.', errors: ['Swinging', 'Shrugging'], variations: [], applications: 'Shoulder width and deltoid volume.' }),
  x('rear-delt-fly', 'Rear delt fly', { group: 'shoulders', pattern: 'isolation', equipment: 'dumbbell', category: 'isolation', difficulty: 1, primary: ['Posterior deltoid'], secondary: ['Rhomboids'], purpose: ['hypertrophy'], instructions: ['Hinge forward and raise the weights out wide.'], mechanics: 'Horizontal abduction.', errors: ['Rowing instead of flying'], variations: ['face-pull'], applications: 'Rear-shoulder balance.' }),
  x('face-pull', 'Face pull', { group: 'shoulders', pattern: 'horizontal-pull', equipment: 'cable', category: 'isolation', difficulty: 1, primary: ['Posterior deltoid', 'External rotators'], secondary: ['Trapezius'], purpose: ['hypertrophy', 'prehab'], instructions: ['Pull the rope toward the face, separating the hands.'], mechanics: 'Horizontal abduction with external rotation.', errors: ['Using too much weight'], variations: ['rear-delt-fly'], applications: 'Upper-back and shoulder balance for pressers.' }),
  x('front-raise', 'Front raise', { group: 'shoulders', pattern: 'isolation', equipment: 'dumbbell', category: 'isolation', difficulty: 1, primary: ['Anterior deltoid'], secondary: [], purpose: ['hypertrophy'], instructions: ['Raise the weights in front to shoulder height.'], mechanics: 'Shoulder flexion.', errors: ['Swinging'], variations: [], applications: 'Anterior deltoid isolation (often already trained by pressing).' }),
  // Arms
  x('barbell-curl', 'Barbell curl', { group: 'arms', pattern: 'isolation', equipment: 'barbell', category: 'isolation', difficulty: 1, primary: ['Biceps brachii'], secondary: ['Brachialis', 'Forearms'], purpose: ['hypertrophy'], instructions: ['Curl the bar keeping the elbows by the sides.'], mechanics: 'Elbow flexion.', errors: ['Swinging the trunk'], variations: ['preacher-curl', 'hammer-curl', 'cable-curl'], applications: 'Elbow-flexor size.' }),
  x('preacher-curl', 'Preacher curl', { group: 'arms', pattern: 'isolation', equipment: 'barbell', category: 'isolation', difficulty: 1, primary: ['Biceps brachii'], secondary: ['Brachialis'], purpose: ['hypertrophy'], instructions: ['Arms on the pad, curl without lifting the elbows.'], mechanics: 'Elbow flexion emphasising the stretched position.', errors: ['Dropping out of the bottom'], variations: ['barbell-curl'], applications: 'Biceps in the lengthened range.' }),
  x('hammer-curl', 'Hammer curl', { group: 'arms', pattern: 'isolation', equipment: 'dumbbell', category: 'isolation', difficulty: 1, primary: ['Brachialis', 'Brachioradialis'], secondary: ['Biceps brachii'], purpose: ['hypertrophy'], instructions: ['Neutral grip, curl to the shoulder.'], mechanics: 'Elbow flexion with neutral forearm.', errors: ['Swinging'], variations: ['barbell-curl'], applications: 'Forearm and brachialis size.' }),
  x('cable-curl', 'Cable curl', { group: 'arms', pattern: 'isolation', equipment: 'cable', category: 'isolation', difficulty: 1, primary: ['Biceps brachii'], secondary: [], purpose: ['hypertrophy'], instructions: ['Curl the handle with constant tension.'], mechanics: 'Elbow flexion.', errors: ['Elbows drifting forward'], variations: ['barbell-curl'], applications: 'Biceps volume.' }),
  x('skull-crusher', 'Skull crusher', { group: 'arms', pattern: 'isolation', equipment: 'barbell', category: 'isolation', difficulty: 2, primary: ['Triceps brachii'], secondary: [], purpose: ['hypertrophy'], instructions: ['Lower the bar toward the forehead by bending the elbows, then extend.'], mechanics: 'Elbow extension with shoulders flexed.', errors: ['Elbows flaring', 'Moving the upper arm'], variations: ['triceps-pushdown', 'overhead-extension'], applications: 'Triceps strength for pressing lockout.' }),
  x('triceps-pushdown', 'Triceps pushdown', { group: 'arms', pattern: 'isolation', equipment: 'cable', category: 'isolation', difficulty: 1, primary: ['Triceps brachii'], secondary: [], purpose: ['hypertrophy'], instructions: ['Elbows by the sides, push the handle down to lockout.'], mechanics: 'Elbow extension.', errors: ['Leaning over the handle'], variations: ['skull-crusher'], applications: 'Triceps volume.' }),
  x('overhead-extension', 'Overhead triceps extension', { group: 'arms', pattern: 'isolation', equipment: 'cable', category: 'isolation', difficulty: 1, primary: ['Triceps brachii (long head)'], secondary: [], purpose: ['hypertrophy'], instructions: ['Arms overhead, lower behind the head and extend.'], mechanics: 'Elbow extension with the long head stretched.', errors: ['Elbows flaring wide'], variations: ['skull-crusher'], applications: 'Long-head triceps development.' }),
  // Legs accessories
  x('leg-press', 'Leg press', { group: 'legs', pattern: 'squat', equipment: 'machine', category: 'compound', difficulty: 1, primary: ['Quadriceps', 'Gluteus maximus'], secondary: ['Adductors'], purpose: ['hypertrophy'], instructions: ['Feet shoulder width on the platform.', 'Lower until the hips begin to tuck, then press.'], mechanics: 'Machine-supported knee and hip extension.', errors: ['Lower back rounding off the pad', 'Locking out violently'], variations: ['hack-squat'], applications: 'Leg volume without spinal loading.' }),
  x('hack-squat', 'Hack squat', { group: 'legs', pattern: 'squat', equipment: 'machine', category: 'compound', difficulty: 1, primary: ['Quadriceps'], secondary: ['Gluteus maximus'], purpose: ['hypertrophy'], instructions: ['Back on the pad, descend deep and drive up.'], mechanics: 'Guided squat with an upright trunk.', errors: ['Heels lifting'], variations: ['leg-press'], applications: 'Quad hypertrophy.' }),
  x('leg-extension', 'Leg extension', { group: 'legs', pattern: 'isolation', equipment: 'machine', category: 'isolation', difficulty: 1, primary: ['Quadriceps'], secondary: [], purpose: ['hypertrophy'], instructions: ['Extend the knees fully and lower under control.'], mechanics: 'Knee extension.', errors: ['Using momentum'], variations: [], applications: 'Quad isolation, including rectus femoris.' }),
  x('leg-curl', 'Leg curl', { group: 'legs', pattern: 'isolation', equipment: 'machine', category: 'isolation', difficulty: 1, primary: ['Hamstrings'], secondary: ['Gastrocnemius'], purpose: ['hypertrophy'], instructions: ['Curl the pad toward the glutes, control the return.'], mechanics: 'Knee flexion.', errors: ['Hips lifting'], variations: ['romanian-deadlift'], applications: 'Hamstring knee-flexion strength.' }),
  x('lunge', 'Lunge', { group: 'legs', pattern: 'lunge', equipment: 'dumbbell', category: 'compound', difficulty: 2, primary: ['Quadriceps', 'Gluteus maximus'], secondary: ['Adductors', 'Calves'], purpose: ['hypertrophy', 'balance'], instructions: ['Step forward and lower the back knee toward the floor.', 'Push back to the start.'], mechanics: 'Unilateral knee and hip extension.', errors: ['Front knee collapsing inward'], variations: [], applications: 'Single-leg strength and balance.' }),
  x('calf-raise', 'Calf raise', { group: 'legs', pattern: 'isolation', equipment: 'machine', category: 'isolation', difficulty: 1, primary: ['Gastrocnemius', 'Soleus'], secondary: [], purpose: ['hypertrophy'], instructions: ['Rise onto the toes, pause, and lower to a full stretch.'], mechanics: 'Ankle plantarflexion.', errors: ['Bouncing'], variations: [], applications: 'Calf development.' }),
];

const custom: Exercise[] = [];

export function setCustomExercises(list: Exercise[]): void {
  custom.splice(0, custom.length, ...list);
}

export function allExercises(): Exercise[] {
  return [...EXERCISES, ...custom];
}

export function getExercise(id: string): Exercise | undefined {
  return EXERCISES.find((e) => e.id === id) ?? custom.find((e) => e.id === id);
}

export function exerciseName(id: string): string {
  return getExercise(id)?.name ?? 'Unknown exercise';
}

export function liftFamily(id: string): import('@/lib/types').LiftFamily | undefined {
  return getExercise(id)?.family;
}

/** The lift used to represent each family on the dashboard and in VBT. */
export const FAMILY_LABEL: Record<LiftFamily, string> = { squat: 'Squat', bench: 'Bench press', deadlift: 'Deadlift' };

/** Phases of each lift used for sticking-region analysis. */
export const STICKING_REGIONS: Record<LiftFamily, string[]> = {
  squat: ['Bottom position', 'Initial ascent', 'Mid-ascent', 'Lockout'],
  bench: ['Off the chest', 'Initial press', 'Mid-range', 'Lockout'],
  deadlift: ['Floor break', 'Below knee', 'Above knee', 'Lockout'],
};

/** Variations commonly used to investigate each region (to be tested, not prescribed). */
export const REGION_VARIATIONS: Record<string, { id: string; why: string }[]> = {
  'Bottom position': [{ id: 'pause-squat', why: 'removes the stretch reflex so strength out of the hole can be trained and observed' }, { id: 'pin-squat', why: 'starts from the bottom at a fixed height' }],
  'Initial ascent': [{ id: 'pause-squat', why: 'pausing makes the first part of the ascent a concentric-only effort' }, { id: 'tempo-squat', why: 'slow eccentric rehearses the position before driving up' }],
  'Mid-ascent': [{ id: 'pin-squat', why: 'pins set just below the slow point train that range directly' }, { id: 'front-squat', why: 'an upright trunk demands more from the quads through mid-range' }],
  'squat:Lockout': [{ id: 'tempo-squat', why: 'controlled reps expose where the finish slows' }, { id: 'pin-squat', why: 'pins set high train the top range' }],
  'bench:Lockout': [{ id: 'close-grip-bench', why: 'greater triceps demand for pressing lockout' }],
  'deadlift:Lockout': [{ id: 'block-pull', why: 'heavier loading of the top range' }, { id: 'rack-pull', why: 'similar to block pulls' }],
  'Off the chest': [{ id: 'paused-bench', why: 'removes the bounce so the press starts from a dead stop' }, { id: 'larsen-press', why: 'removes leg drive to expose upper-body stability' }],
  'Initial press': [{ id: 'spoto-press', why: 'pausing just above the chest trains the first few centimetres of the press' }, { id: 'paused-bench', why: 'trains starting strength off the chest' }],
  'Mid-range': [{ id: 'spoto-press', why: 'control through the lower half of the press' }, { id: 'incline-bench', why: 'more shoulder involvement through mid-range' }],
  'Floor break': [{ id: 'deficit-deadlift', why: 'a longer pull makes the start harder' }, { id: 'paused-deadlift', why: 'a pause just off the floor trains position at break' }],
  'Below knee': [{ id: 'paused-deadlift', why: 'a pause below the knee trains the bar staying close at that point' }, { id: 'romanian-deadlift', why: 'hamstring and hinge strength in that range' }],
  'Above knee': [{ id: 'block-pull', why: 'trains the above-knee range with heavier loads' }, { id: 'rack-pull', why: 'similar to block pulls' }],
};

export function regionVariations(family: LiftFamily, region: string): { id: string; why: string }[] {
  return REGION_VARIATIONS[`${family}:${region}`] ?? REGION_VARIATIONS[region] ?? [];
}
