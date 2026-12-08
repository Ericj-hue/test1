/**
 * StrengthMandem visual language: a dark laboratory palette. Orange and red
 * are reserved for warnings and exceptional results.
 */
import { Platform, type TextStyle } from 'react-native';

export const color = {
  obsidian: '#07090C',
  graphite: '#0F1318',
  graphiteRaised: '#151B22',
  panel: 'rgba(21, 27, 34, 0.86)',
  glass: 'rgba(120, 170, 210, 0.06)',
  midnight: '#0B1A2E',
  line: 'rgba(160, 190, 215, 0.12)',
  lineStrong: 'rgba(160, 190, 215, 0.26)',
  grid: 'rgba(110, 170, 220, 0.07)',
  text: '#F3F6F9',
  textDim: '#B5C0CB',
  textMuted: '#7C8895',
  titanium: '#C9D1D9',
  ice: '#9FD3FF',
  cyan: '#38D6F5',
  cyanSoft: 'rgba(56, 214, 245, 0.14)',
  blue: '#3D8BFF',
  blueSoft: 'rgba(61, 139, 255, 0.16)',
  violet: '#9C8CFF',
  success: '#45D39A',
  warning: '#FF9F43',
  warningSoft: 'rgba(255, 159, 67, 0.14)',
  danger: '#FF5A5F',
  dangerSoft: 'rgba(255, 90, 95, 0.14)',
} as const;

/** Series colours for charts, in order. */
export const series = [color.cyan, color.blue, color.violet, color.titanium, color.success];

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 6, md: 10, lg: 14 } as const;

const mono = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, SFMono-Regular, Menlo, monospace' });

export const type = {
  display: { fontSize: 30, fontWeight: '700', letterSpacing: -0.6, color: color.text } satisfies TextStyle,
  title: { fontSize: 20, fontWeight: '700', letterSpacing: -0.3, color: color.text } satisfies TextStyle,
  heading: { fontSize: 16, fontWeight: '600', color: color.text } satisfies TextStyle,
  body: { fontSize: 15, lineHeight: 21, color: color.textDim } satisfies TextStyle,
  small: { fontSize: 13, lineHeight: 18, color: color.textMuted } satisfies TextStyle,
  label: { fontSize: 11, fontWeight: '600', letterSpacing: 1.4, textTransform: 'uppercase', color: color.textMuted } satisfies TextStyle,
  metric: { fontSize: 28, fontWeight: '700', letterSpacing: -0.5, color: color.text, fontVariant: ['tabular-nums'] } satisfies TextStyle,
  metricSmall: { fontSize: 18, fontWeight: '700', color: color.text, fontVariant: ['tabular-nums'] } satisfies TextStyle,
  mono: { fontFamily: mono, fontSize: 12, color: color.textMuted } satisfies TextStyle,
};
