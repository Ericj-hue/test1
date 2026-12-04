export type Lift = 'squat' | 'bench' | 'deadlift';
export const LIFTS: Lift[] = ['squat', 'bench', 'deadlift'];
export const LIFT_NAME: Record<Lift, string> = { squat: 'Squat', bench: 'Bench press', deadlift: 'Deadlift' };
export const LIFT_SHORT: Record<Lift, string> = { squat: 'Squat', bench: 'Bench', deadlift: 'Deadlift' };

export type Unit = 'kg' | 'lb';
export type Sex = 'male' | 'female';
export type Category = Lift | 'accessory';
export type Muscle = 'quads' | 'hamstrings' | 'glutes' | 'lowerBack' | 'upperBack' | 'chest' | 'shoulders' | 'triceps' | 'biceps' | 'core' | 'calves';

/** Every saved record. `modifiedAt` decides which copy wins when devices disagree. */
export interface Doc {
  id: string;
  modifiedAt: number;
  /** Demo data, always labelled in the app and removable in one tap. */
  sample?: boolean;
}

export interface Exercise extends Doc {
  name: string;
  category: Category;
  muscles: Muscle[];
  /** Counts towards the squat, bench or deadlift record. */
  main?: boolean;
  custom?: boolean;
  bar?: boolean;
}

export type SetKind = 'warmup' | 'working' | 'top' | 'backoff' | 'failure';
export const SET_KINDS: SetKind[] = ['warmup', 'working', 'top', 'backoff', 'failure'];
export const KIND_LABEL: Record<SetKind, string> = { warmup: 'Warm-up', working: 'Working', top: 'Top set', backoff: 'Back-off', failure: 'To failure' };

export type Gear = 'belt' | 'sleeves' | 'kneeWraps' | 'wristWraps' | 'straps' | 'chalk';
export const GEAR_LABEL: Record<Gear, string> = { belt: 'Belt', sleeves: 'Knee sleeves', kneeWraps: 'Knee wraps', wristWraps: 'Wrist wraps', straps: 'Straps', chalk: 'Chalk' };

export interface SetEntry {
  id: string;
  kind: SetKind;
  kg: number;
  reps: number;
  rpe?: number;
  rir?: number;
  /** Seconds of rest before this set. */
  rest?: number;
  gear?: Gear[];
  notes?: string;
  videoId?: string;
  done: boolean;
  doneAt?: number;
  /** A failed attempt: kept in the log, never counted as a record. */
  missed?: boolean;
  target?: { kg?: number; reps: number; rpe?: number; pct?: number };
}

/** How a movement was performed. Which fields appear depends on the lift. */
export interface Technique {
  grip?: 'close' | 'medium' | 'wide' | 'max';
  pauseSec?: number;
  style?: 'touch-and-go' | 'paused' | 'dead-stop';
  commands?: boolean;
  setup?: string;
  stance?: 'narrow' | 'medium' | 'wide' | 'conventional' | 'sumo';
  hold?: 'double-overhand' | 'mixed' | 'hook';
}

export interface WorkoutExercise {
  id: string;
  exerciseId: string;
  /** Exercises sharing a letter are done as a superset. */
  superset?: string;
  notes?: string;
  technique?: Technique;
  restSec?: number;
  sets: SetEntry[];
}

export interface Workout extends Doc {
  name: string;
  startedAt: number;
  /** Local calendar day the session was trained (yyyy-mm-dd), so the server files it on the right day. */
  date?: string;
  endedAt?: number;
  status: 'active' | 'done';
  exercises: WorkoutExercise[];
  notes?: string;
  programId?: string;
  dayId?: string;
  week?: number;
  /** Planned work at the start, for planned-versus-actual. */
  plan?: { exerciseId: string; sets: number; reps: number; kg: number }[];
  visibility?: 'private' | 'friends';
}

export interface Bodyweight extends Doc { date: string; kg: number; note?: string }

export const SORE_AREAS = ['lowerBack', 'quads', 'hamstrings', 'glutes', 'chest', 'shoulders', 'triceps', 'biceps', 'upperBack'] as const;
export type SoreArea = (typeof SORE_AREAS)[number];
export const AREA_LABEL: Record<SoreArea, string> = { lowerBack: 'Lower back', quads: 'Quads', hamstrings: 'Hamstrings', glutes: 'Glutes', chest: 'Chest', shoulders: 'Shoulders', triceps: 'Triceps', biceps: 'Biceps', upperBack: 'Upper back' };

export interface Recovery extends Doc {
  date: string;
  sleepH?: number;
  /** 1 (worst) to 5 (best), except fatigue and stress where 5 is worst. */
  sleepQ?: number;
  fatigue?: number;
  stress?: number;
  energy?: number;
  motivation?: number;
  /** 0 to 5 per area. */
  soreness: Partial<Record<SoreArea, number>>;
  restDay?: boolean;
  /** 0 to 10, as reported. */
  pain?: number;
  painNote?: string;
  symptoms?: string[];
  notes?: string;
}

export interface Nutrition extends Doc { date: string; kcal?: number; protein?: number; carbs?: number; fat?: number; waterL?: number; notes?: string; training?: string }

export type LoadType = 'pct' | 'rpe' | 'rir' | 'kg' | 'free';
export interface PlannedSet { id: string; kind: SetKind; count: number; reps: number; load: LoadType; value: number; rpe?: number; rest: number }
export interface ProgramExercise { id: string; exerciseId: string; superset?: string; note?: string; sets: PlannedSet[] }
export interface ProgramDay { id: string; name: string; /** 0 = Monday */ weekday?: number; exercises: ProgramExercise[] }
export type BlockKind = 'hypertrophy' | 'volume' | 'strength' | 'peak' | 'taper' | 'deload';
export interface Block {
  id: string;
  kind: BlockKind;
  name: string;
  weeks: number;
  /** Added to every percentage, and how much it rises each week, in percentage points. */
  shift: number;
  step: number;
  /** Scales the number of sets. */
  setScale: number;
}
export interface Program extends Doc {
  name: string;
  split: string;
  notes?: string;
  days: ProgramDay[];
  blocks: Block[];
  trainingMax: Partial<Record<Lift, number>>;
  rounding: number;
  active: boolean;
  startDate?: string;
  endedDate?: string;
}

export interface Cycle extends Doc { name: string; kind: BlockKind | 'custom'; start: string; end: string; programId?: string; notes?: string }

export interface Attempt { kg?: number; result?: 'good' | 'miss'; notes?: string }
export type Equipment = 'raw' | 'wraps' | 'single' | 'multi';
export interface Competition extends Doc {
  name: string;
  date: string;
  federation: string;
  weightClass: string;
  equipment: Equipment;
  sex?: Sex;
  location?: string;
  weighInKg?: number;
  targetTotal?: number;
  attempts: Record<Lift, Attempt[]>;
  place?: number;
  notes?: string;
  prep?: { text: string; done: boolean }[];
  status: 'planned' | 'done';
}
export interface Federation extends Doc { name: string; classesM: number[]; classesF: number[]; scoring: 'gl' | 'dots' | 'wilks' | 'wilks2'; custom?: boolean; note?: string }

export interface Goal extends Doc { kind: 'total' | 'lift' | 'relative' | 'bodyweight' | 'sessions' | 'custom'; title: string; lift?: Lift; target?: number; due?: string; doneAt?: string }

export type XpKind = 'workout' | 'bodyweight' | 'recovery' | 'pr' | 'week' | 'cycle' | 'streak' | 'mission' | 'challenge' | 'achievement' | 'review';
export interface XpEntry extends Doc { date: number; amount: number; reason: string; kind: XpKind }
export interface Unlocked extends Doc { date: number }

export interface VideoMark { id: string; t: number; text: string }
export interface Video extends Doc {
  title: string;
  lift: Lift | 'other';
  exerciseId?: string;
  date: number;
  workoutId?: string;
  setId?: string;
  kg?: number;
  reps?: number;
  notes?: string;
  marks: VideoMark[];
  tags: string[];
  /** Where the file is on this device. Files stay on the device unless uploaded. */
  uri?: string;
  cloudPath?: string;
  /** Picture size as shown, from the picker. Phones report the track size unrotated. */
  w?: number;
  h?: number;
  /** Tracked bar path: [time, x, y] with x and y as fractions of the frame height. */
  path?: { points: [number, number, number][]; plateFrac: number };
}

export interface CoachMessage extends Doc { role: 'user' | 'coach'; text: string; date: number; source?: 'device' | 'claude'; evidence?: string[] }
export interface Notice extends Doc { date: number; kind: string; title: string; body: string; read: boolean; link?: string }
export interface Rack extends Doc { name: string; barKg: number; collarKg: number; plates: { kg: number; pairs: number }[]; active: boolean }

export interface AvatarConfig { body: string; skin: string; outfit: string; outfitColor: string; shoes: string; belt: string; wraps: string; knees: string; hair: string; hairColor: string; accessory: string; pose: string; scene: string }

export interface Profile extends Doc {
  name: string;
  birthYear?: number;
  heightCm?: number;
  bodyweightKg?: number;
  country?: string;
  sex?: Sex;
  photo?: string;
  experience?: 'new' | 'beginner' | 'intermediate' | 'advanced' | 'elite';
  trainingYears?: number;
  frequency?: number;
  style?: { squat?: 'high' | 'low'; deadlift?: 'conventional' | 'sumo' };
  federation?: string;
  weightClass?: string;
  competes?: 'no' | 'curious' | 'yes';
  equipment?: Equipment;
  gymAccess?: string[];
  gymHours?: string;
  /** Self-reported bests from before using the app. */
  history: Partial<Record<Lift, { kg: number; date?: string }>>;
  bestMeetTotal?: number;
  goals: string[];
  days: number[];
  time?: string;
  coaching?: 'direct' | 'supportive' | 'technical';
  exercisePrefs?: string[];
  onboarded: boolean;
  avatar: AvatarConfig;
}

export interface Prefs extends Doc {
  unit: Unit;
  formula: 'epley' | 'brzycki' | 'lombardi' | 'custom';
  customFormula: string;
  useRir: boolean;
  wilksVersion: 'wilks' | 'wilks2';
  restSec: number;
  autoRest: boolean;
  sound: boolean;
  volume: number;
  haptics: boolean;
  celebrate: 'full' | 'reduced' | 'off';
  graphics: 'high' | 'low';
  effort: 'rpe' | 'rir';
  cards: { id: string; hidden?: boolean }[];
  notify: Record<string, boolean>;
  notifyTime: string;
  weeklyTarget: number;
  xp: Record<XpKind, number>;
  privacy: { profile: 'public' | 'friends' | 'private'; leaderboard: boolean; shareBodyweight: boolean; shareWorkouts: boolean; sharePrs: boolean; coachCloud: boolean };
}

export interface Collections {
  profile: Profile;
  prefs: Prefs;
  exercises: Exercise;
  workouts: Workout;
  bodyweight: Bodyweight;
  recovery: Recovery;
  nutrition: Nutrition;
  programs: Program;
  cycles: Cycle;
  competitions: Competition;
  federations: Federation;
  goals: Goal;
  xp: XpEntry;
  unlocked: Unlocked;
  videos: Video;
  coach: CoachMessage;
  notices: Notice;
  racks: Rack;
}
export type CollectionName = keyof Collections;
export const COLLECTIONS: CollectionName[] = ['profile', 'prefs', 'exercises', 'workouts', 'bodyweight', 'recovery', 'nutrition', 'programs', 'cycles', 'competitions', 'federations', 'goals', 'xp', 'unlocked', 'videos', 'coach', 'notices', 'racks'];
export type Db = { [K in CollectionName]: Record<string, Collections[K]> };
