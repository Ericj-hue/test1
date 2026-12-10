import { Platform, useWindowDimensions, type TextStyle, type ViewStyle } from 'react-native';

import type { Lift } from '@/engine/types';

export const c = {
  bg: '#08090B',
  bg2: '#101216',
  card: '#17191E',
  raised: '#202329',
  line: 'rgba(192, 197, 204, 0.11)',
  lineStrong: 'rgba(192, 197, 204, 0.24)',
  orange: '#F97316',
  ember: '#FF5722',
  silver: '#C0C5CC',
  text: '#FFFFFF',
  dim: '#A1A1AA',
  /** Small labels: still 4.5:1 on cards. */
  mute: '#8B8D96',
  good: '#22C55E',
  warn: '#F59E0B',
  bad: '#EF4444',
  onOrange: '#140803',
} as const;

/** Validated for colour-blind separation and contrast on #101216. */
export const LIFT_COLOR: Record<Lift, string> = { squat: '#DE2F3E', bench: '#3A86F5', deadlift: '#DB7C06' };
/** Brighter steps, for text and thin details on dark. */
export const LIFT_TEXT: Record<Lift, string> = { squat: '#FF6B73', bench: '#7DB2FF', deadlift: '#FFB057' };
export const LIFT_TAG: Record<Lift, string> = { squat: 'Inferno', bench: 'Voltage', deadlift: 'Molten' };

export const font = {
  black: 'SairaCondensed_800ExtraBold',
  head: 'SairaCondensed_700Bold',
  semi: 'SairaCondensed_600SemiBold',
  body: 'Barlow_400Regular',
  medium: 'Barlow_500Medium',
  strong: 'Barlow_600SemiBold',
} as const;

export const tabular: TextStyle = { fontVariant: ['tabular-nums'] };
export const noSelect = Platform.OS === 'web' ? ({ userSelect: 'none' } as TextStyle) : {};
export const gradient = (value: string): ViewStyle => ({ experimental_backgroundImage: value, ...(Platform.OS === 'web' ? { backgroundImage: value } : {}) }) as ViewStyle;
export const alpha = (hex: string, a: number) => `${hex}${Math.round(a * 255).toString(16).padStart(2, '0')}`;

export const MAX_WIDTH = 1180;
export const RAIL = 208;
export function useLayout() {
  const { width, height } = useWindowDimensions();
  const wide = width >= 900;
  const inner = Math.min(MAX_WIDTH, width - (wide ? RAIL : 0));
  const gutter = width < 600 ? 16 : 28;
  return { width, height, wide, inner, gutter, content: inner - gutter * 2, cols: inner >= 1000 ? 3 : inner >= 640 ? 2 : 1 };
}
