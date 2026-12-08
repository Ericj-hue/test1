/**
 * App data, saved on the device (AsyncStorage). Videos are copied into the
 * app's private document folder and are never uploaded.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { DEFAULT_PLATES_KG } from '@/lib/strength';
import type {
  AthleteProfile,
  CustomExercise,
  Experiment,
  Program,
  RecoveryEntry,
  Settings,
  TrainingSession,
  VideoAnalysis,
} from '@/lib/types';
import { DEFAULT_MVT } from '@/lib/vbt';

export const DEFAULT_SETTINGS: Settings = {
  unit: 'kg',
  formula: 'epley',
  velocityLossThreshold: 20,
  velocityLossMode: 'fastest',
  mvt: { squat: DEFAULT_MVT.squat, bench: DEFAULT_MVT.bench, deadlift: DEFAULT_MVT.deadlift },
  barKg: 20,
  plates: DEFAULT_PLATES_KG,
  defaultFps: 30,
  dashboard: (['insight', 'lifts', 'readiness', 'velocity', 'analyses', 'trend', 'volume', 'program', 'sessions'] as const).map((widget) => ({ widget, visible: true })),
  reduceMotion: false,
};

export const EMPTY_PROFILE: AthleteProfile = { displayName: '', goals: [], mainLifts: [], equipment: [], testedMax: {} };

export interface AppData {
  version: 1;
  onboarded: boolean;
  profile: AthleteProfile;
  settings: Settings;
  sessions: TrainingSession[];
  analyses: VideoAnalysis[];
  experiments: Experiment[];
  recovery: RecoveryEntry[];
  programs: Program[];
  activeProgramId?: string;
  customExercises: CustomExercise[];
  bodyweightLog: { date: string; kg: number }[];
}

interface Actions {
  completeOnboarding(profile: AthleteProfile, unit: Settings['unit']): void;
  updateProfile(patch: Partial<AthleteProfile>): void;
  updateSettings(patch: Partial<Settings>): void;
  saveSession(session: TrainingSession): void;
  deleteSession(id: string): void;
  saveAnalysis(analysis: VideoAnalysis): void;
  deleteAnalysis(id: string): void;
  saveExperiment(exp: Experiment): void;
  deleteExperiment(id: string): void;
  saveRecovery(entry: RecoveryEntry): void;
  deleteRecovery(id: string): void;
  saveProgram(program: Program): void;
  deleteProgram(id: string): void;
  setActiveProgram(id?: string): void;
  saveCustomExercise(ex: CustomExercise): void;
  deleteCustomExercise(id: string): void;
  logBodyweight(kg: number, date: string): void;
  importData(data: AppData): void;
  resetAll(): void;
}

const initial: AppData = {
  version: 1,
  onboarded: false,
  profile: EMPTY_PROFILE,
  settings: DEFAULT_SETTINGS,
  sessions: [],
  analyses: [],
  experiments: [],
  recovery: [],
  programs: [],
  customExercises: [],
  bodyweightLog: [],
};

const upsert = <T extends { id: string }>(list: T[], item: T) =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];

export const useStore = create<AppData & Actions & { hydrated: boolean }>()(
  persist(
    (set) => ({
      ...initial,
      hydrated: false,
      completeOnboarding: (profile, unit) =>
        set((s) => ({
          onboarded: true,
          profile,
          settings: { ...s.settings, unit },
          bodyweightLog: profile.bodyweightKg ? [...s.bodyweightLog, { date: new Date().toISOString(), kg: profile.bodyweightKg }] : s.bodyweightLog,
        })),
      updateProfile: (patch) => set((s) => ({ profile: { ...s.profile, ...patch } })),
      updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
      saveSession: (session) => set((s) => ({ sessions: upsert(s.sessions, session) })),
      deleteSession: (id) => set((s) => ({ sessions: s.sessions.filter((x) => x.id !== id) })),
      saveAnalysis: (a) => set((s) => ({ analyses: upsert(s.analyses, a) })),
      deleteAnalysis: (id) => set((s) => ({ analyses: s.analyses.filter((x) => x.id !== id) })),
      saveExperiment: (e) => set((s) => ({ experiments: upsert(s.experiments, e) })),
      deleteExperiment: (id) =>
        set((s) => ({
          experiments: s.experiments.filter((x) => x.id !== id),
          sessions: s.sessions.map((x) => (x.experimentId === id ? { ...x, experimentId: undefined, experimentCondition: undefined } : x)),
        })),
      saveRecovery: (e) => set((s) => ({ recovery: upsert(s.recovery.filter((x) => x.date !== e.date || x.id === e.id), e) })),
      deleteRecovery: (id) => set((s) => ({ recovery: s.recovery.filter((x) => x.id !== id) })),
      saveProgram: (p) => set((s) => ({ programs: upsert(s.programs, p), activeProgramId: s.activeProgramId ?? p.id })),
      deleteProgram: (id) => set((s) => ({ programs: s.programs.filter((x) => x.id !== id), activeProgramId: s.activeProgramId === id ? undefined : s.activeProgramId })),
      setActiveProgram: (id) => set({ activeProgramId: id }),
      saveCustomExercise: (ex) => set((s) => ({ customExercises: upsert(s.customExercises, ex) })),
      deleteCustomExercise: (id) => set((s) => ({ customExercises: s.customExercises.filter((x) => x.id !== id) })),
      logBodyweight: (kg, date) => set((s) => ({ bodyweightLog: [...s.bodyweightLog, { date, kg }], profile: { ...s.profile, bodyweightKg: kg } })),
      importData: (data) => set({ ...initial, ...data, settings: { ...DEFAULT_SETTINGS, ...data.settings } }),
      resetAll: () => set({ ...initial }),
    }),
    {
      name: 'strengthmandem-v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ hydrated: _h, ...rest }) => {
        const data: Partial<typeof rest> = {};
        for (const [k, v] of Object.entries(rest)) if (typeof v !== 'function') (data as Record<string, unknown>)[k] = v;
        return data;
      },
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<AppData>;
        return { ...current, ...p, settings: { ...DEFAULT_SETTINGS, ...p.settings } };
      },
      onRehydrateStorage: () => () => useStore.setState({ hydrated: true }),
    },
  ),
);

export function exportableData(): AppData {
  const s = useStore.getState();
  return {
    version: 1,
    onboarded: s.onboarded,
    profile: s.profile,
    settings: s.settings,
    sessions: s.sessions,
    analyses: s.analyses,
    experiments: s.experiments,
    recovery: s.recovery,
    programs: s.programs,
    activeProgramId: s.activeProgramId,
    customExercises: s.customExercises,
    bodyweightLog: s.bodyweightLog,
  };
}
