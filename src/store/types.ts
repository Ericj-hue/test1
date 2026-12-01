import type { FoulDistribution, Match, Tournament, TournamentFormat } from '../engine';

export type ThemeName = 'baize' | 'midnight' | 'light' | 'gold' | 'cinematic';
export type BackgroundName = 'classic' | 'club' | 'macro' | 'arena' | 'noir' | 'custom';
export type GraphicsQuality = 'low' | 'medium' | 'high';
export type AnimationLevel = 'off' | 'subtle' | 'full';
export type HapticStrength = 'light' | 'normal' | 'strong';

export interface PlayerProfile {
  id: string;
  name: string;
  /** Accent colour used for the player's badge. */
  colour: string;
  createdAt: number;
}

/** The most recent match set-up, offered as the starting point for the next one. */
export interface LastSetup {
  names: string[];
  bestOf: number;
  totalReds: number;
  foulDistribution: Exclude<FoulDistribution, 'opponent'>;
}

export interface Settings {
  sound: boolean;
  haptics: boolean;
  /** Keep the screen on while a frame is being scored. */
  keepAwake: boolean;
  theme: ThemeName;
  background: BackgroundName;
  /** Address of the player's own wallpaper on this device. */
  wallpaper: string | null;
  /** 0 to 20. */
  blur: number;
  /** Background brightness, 20 to 100 percent. */
  brightness: number;
  graphics: GraphicsQuality;
  animation: AnimationLevel;
  /** 10 to 100 percent. */
  volume: number;
  /** Sounds for big breaks and frame wins. */
  celebrationSounds: boolean;
  hapticStrength: HapticStrength;
  /** Show the 3D table while scoring. */
  showTable: boolean;
  lastSetup: LastSetup | null;
}

export interface AppData {
  settings: Settings;
  profiles: PlayerProfile[];
  /** Every saved match: unfinished ones (with their event logs) and finished ones. */
  matches: Match[];
  tournaments: Tournament[];
}

export interface NewTournamentInput {
  name: string;
  format: TournamentFormat;
  bestOf: number;
  totalReds: number;
  names: string[];
}

export interface NewMatchInput {
  players: { name: string; profileId: string | null }[];
  bestOf: number;
  totalReds: number;
  foulDistribution: Exclude<FoulDistribution, 'opponent'>;
}

export const DEFAULT_SETTINGS: Settings = {
  sound: true,
  haptics: true,
  keepAwake: true,
  theme: 'baize',
  background: 'club',
  wallpaper: null,
  blur: 0,
  brightness: 70,
  graphics: 'high',
  animation: 'full',
  volume: 100,
  celebrationSounds: true,
  hapticStrength: 'normal',
  showTable: true,
  lastSetup: null,
};

export const EMPTY_DATA: AppData = {
  settings: DEFAULT_SETTINGS,
  profiles: [],
  matches: [],
  tournaments: [],
};

/** Badge colours handed out to new players in turn. */
export const PROFILE_COLOURS = [
  '#E0B24A',
  '#4FA3F7',
  '#F2708B',
  '#5CC98A',
  '#B58CF5',
  '#F59B52',
  '#4DD0C7',
  '#E86A5C',
  '#9BB3C9',
  '#C9D65A',
] as const;
