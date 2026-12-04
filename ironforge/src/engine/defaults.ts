import { DEFAULT_XP } from './progress';
import type { AvatarConfig, Prefs, Profile } from './types';

export const DASH_CARDS: { id: string; label: string }[] = [
  { id: 'today', label: 'Today and next workout' },
  { id: 'lifts', label: 'Squat, bench and deadlift' },
  { id: 'scores', label: 'Total and scores' },
  { id: 'coach', label: 'Coach insight' },
  { id: 'week', label: 'This week' },
  { id: 'missions', label: 'Daily missions' },
  { id: 'chart', label: 'Strength progression' },
  { id: 'cycle', label: 'Training cycle and competition' },
  { id: 'recovery', label: 'Recovery and bodyweight' },
  { id: 'records', label: 'Recent records' },
  { id: 'achievements', label: 'Recent achievements' },
];

export const NOTIFY: { id: string; label: string; text: string; on: boolean }[] = [
  { id: 'workout', label: 'Upcoming workouts', text: 'On training days, at your chosen time', on: true },
  { id: 'rest', label: 'Rest days', text: 'A note that today is for recovery', on: false },
  { id: 'bodyweight', label: 'Bodyweight', text: 'Morning reminder to weigh in', on: false },
  { id: 'recovery', label: 'Recovery check-in', text: 'Evening reminder', on: false },
  { id: 'pr', label: 'New records', text: 'In the notification list', on: true },
  { id: 'challenge', label: 'Challenges', text: 'When a mission or challenge is completed', on: true },
  { id: 'meet', label: 'Competition countdown', text: '30, 14, 7 and 1 day before', on: true },
  { id: 'weekly', label: 'Weekly report', text: 'Monday morning', on: true },
  { id: 'monthly', label: 'Monthly report', text: 'First of the month', on: false },
  { id: 'insight', label: 'Coach insights', text: 'When something in your training changes', on: true },
];

export const DEFAULT_AVATAR: AvatarConfig = { body: 'athlete', skin: 'tan', outfit: 'shorts', outfitColor: 'black', shoes: 'flat', belt: 'black', wraps: 'none', knees: 'sleeves', hair: 'short', hairColor: 'dark', accessory: 'none', pose: 'stand', scene: 'forge' };

export const defaultProfile = (): Profile => ({ id: 'me', modifiedAt: 0, name: '', history: {}, goals: [], days: [], onboarded: false, avatar: DEFAULT_AVATAR });

export const defaultPrefs = (): Prefs => ({
  id: 'me', modifiedAt: 0, unit: 'kg', formula: 'epley', customFormula: 'w * (1 + r / 30)', useRir: false, wilksVersion: 'wilks2', restSec: 180, autoRest: true,
  sound: true, volume: 70, haptics: true, celebrate: 'full', graphics: 'high', effort: 'rpe',
  cards: DASH_CARDS.map((c) => ({ id: c.id })),
  notify: Object.fromEntries(NOTIFY.map((x) => [x.id, x.on])), notifyTime: '17:00', weeklyTarget: 3, xp: DEFAULT_XP,
  privacy: { profile: 'private', leaderboard: false, shareBodyweight: false, shareWorkouts: false, sharePrs: false, coachCloud: false },
});
