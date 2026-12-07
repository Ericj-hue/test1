/** Domain model. All weights are stored in kilograms; units convert at display. */
import type { OneRmFormula, Sex } from './strength';
import type { VelocityLossMode } from './vbt';

export type Unit = 'kg' | 'lb';
export type LiftFamily = 'squat' | 'bench' | 'deadlift';

export interface AthleteProfile {
  displayName: string;
  age?: number;
  sex?: Sex;
  heightCm?: number;
  bodyweightKg?: number;
  experience?: 'under-1' | '1-3' | '3-5' | '5-10' | '10-plus';
  goals: string[];
  frequency?: number;
  mainLifts: string[];
  equipment: string[];
  /** Anthropometrics (cm), all optional. */
  armCm?: number;
  wingspanCm?: number;
  femurCm?: number;
  tibiaCm?: number;
  torsoCm?: number;
  /** User-entered tested maxima (kg) by exercise id. */
  testedMax: Record<string, { kg: number; date: string }>;
}

export type VelocitySource = 'device' | 'video-timing' | 'video-tracking';

export interface LoggedSet {
  id: string;
  weight: number;
  reps: number;
  rpe?: number;
  rir?: number;
  restS?: number;
  /** Mean concentric velocity per rep (m/s), when measured. */
  repVelocities?: number[];
  peakVelocity?: number;
  velocitySource?: VelocitySource;
  warmup?: boolean;
}

export interface LoggedExercise {
  id: string;
  exerciseId: string;
  sets: LoggedSet[];
  note?: string;
}

export interface TrainingSession {
  id: string;
  date: string; // ISO
  title: string;
  exercises: LoggedExercise[];
  sessionRpe?: number;
  durationMin?: number;
  notes?: string;
  experimentId?: string;
  experimentCondition?: 'A' | 'B';
}

export type CameraAngle = 'side' | 'front' | 'rear' | 'oblique-45';

/** Rep boundaries placed by the athlete on the video (seconds). */
export interface RepMarks {
  id: string;
  start: number;
  bottom: number;
  end: number;
  /** Concentric displacement entered or measured, metres. */
  romM?: number;
  romSource?: 'entered' | 'tracked';
}

export interface TrackPoint {
  t: number;
  /** Normalised by view width so x and y share one scale. */
  x: number;
  y: number;
}

export interface AngleMeasure {
  id: string;
  t: number;
  label: string;
  /** Three points (a–vertex–c) for a joint, two points for a segment vs vertical. */
  points: { x: number; y: number }[];
  degrees: number;
}

export interface Observation {
  id: string;
  t: number;
  text: string;
}

export interface VideoAnalysis {
  id: string;
  createdAt: string;
  uri: string;
  width?: number;
  height?: number;
  durationS?: number;
  fps: number;
  exerciseId: string;
  angle: CameraAngle;
  weightKg?: number;
  trimStart?: number;
  trimEnd?: number;
  reps: RepMarks[];
  barPath: TrackPoint[];
  /** Normalised length of a reference object and its real size in metres. */
  calibration?: { length: number; meters: number; label: string };
  angles: AngleMeasure[];
  observations: Observation[];
  stickingRegion?: string;
  notes?: string;
  sessionId?: string;
}

export interface Experiment {
  id: string;
  createdAt: string;
  question: string;
  exerciseId: string;
  conditionA: string;
  conditionB: string;
  /** Metric compared between conditions. */
  metric: 'e1rm' | 'mean-velocity' | 'rpe' | 'tonnage';
  controlled: string;
  status: 'running' | 'closed';
  conclusion?: string;
}

export interface RecoveryEntry {
  id: string;
  date: string; // yyyy-mm-dd
  bodyweightKg?: number;
  sleepH?: number;
  sleepQuality?: number; // 1–5
  soreness?: number; // 1–5 (5 = very sore)
  energy?: number; // 1–5
  stress?: number; // 1–5 (5 = very stressed)
  restingHr?: number;
  hrvMs?: number;
  caloriesKcal?: number;
  proteinG?: number;
  carbsG?: number;
  fatG?: number;
  waterL?: number;
}

export interface ProgramDay {
  id: string;
  name: string;
  items: { id: string; exerciseId: string; sets: number; reps: string; rpe?: number; restS?: number }[];
}

export interface Program {
  id: string;
  name: string;
  split: 'ppl' | 'upper-lower' | 'full-body' | 'bro' | 'powerlifting' | 'custom';
  days: ProgramDay[];
  notes?: string;
}

export interface CustomExercise {
  id: string;
  name: string;
  group: string;
  equipment: string;
  primary: string[];
  notes?: string;
}

export interface Settings {
  unit: Unit;
  formula: OneRmFormula;
  velocityLossThreshold: number;
  velocityLossMode: VelocityLossMode;
  mvt: Record<LiftFamily, number>;
  barKg: number;
  plates: { weight: number; count: number }[];
  defaultFps: number;
  dashboard: { widget: DashboardWidget; visible: boolean }[];
  reduceMotion: boolean;
  /** Upload a cloud backup automatically while signed in. */
  autoBackup?: boolean;
  lastBackupAt?: string;
  reminders?: { enabled: boolean; weekdays: number[]; hour: number; minute: number };
}

export type DashboardWidget =
  | 'insight'
  | 'lifts'
  | 'velocity'
  | 'analyses'
  | 'trend'
  | 'volume'
  | 'program'
  | 'sessions'
  | 'readiness';
