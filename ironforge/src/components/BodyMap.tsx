import { View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';

import { AREA_LABEL, SORE_AREAS, type SoreArea } from '@/engine';
import { c } from '@/theme';
import { T } from './ui';

/** Regions of a simple front and back figure, on a 100 × 210 grid. */
const FRONT: [SoreArea, string][] = [
  ['shoulders', 'M26 43c-6 1-9 6-9 12l6 4 7-8 3-9Zm48 0c6 1 9 6 9 12l-6 4-7-8-3-9Z'],
  ['chest', 'M33 44c6-2 11-2 16 0v17c-6 4-13 3-17-3Zm34 0c-6-2-11-2-16 0v17c6 4 13 3 17-3Z'],
  ['biceps', 'M17 58l7 4-3 19-7-2Zm66 0-7 4 3 19 7-2Z'],
  ['quads', 'M33 110c5 2 11 2 15 0l-2 42c-4 4-10 3-12 0Zm34 0c-5 2-11 2-15 0l2 42c4 4 10 3 12 0Z'],
];
const BACK: [SoreArea, string][] = [
  ['upperBack', 'M35 43c9-4 21-4 30 0l-3 27c-8 5-16 5-24 0Z'],
  ['triceps', 'M18 56l7 5-3 20-7-2Zm64 0-7 5 3 20 7-2Z'],
  ['lowerBack', 'M39 73c8 4 14 4 22 0l1 18c-8 4-16 4-24 0Z'],
  ['glutes', 'M35 93c6 4 11 4 14 1v18c-6 4-13 3-15-2Zm30 0c-6 4-11 4-14 1v18c6 4 13 3 15-2Z'],
  ['hamstrings', 'M34 115c5 3 10 3 14 0l-2 38c-4 3-9 3-11 0Zm32 0c-5 3-10 3-14 0l2 38c4 3 9 3 11 0Z'],
];
const BODY = 'M50 30c4 0 7 2 8 6l8 4c9 2 18 6 19 16l5 28-3 26c0 3-5 3-5 0l-1-24-8-24-2 30 2 24-3 40-2 42c0 4-9 4-9 0l-3-40-3-38-3 38-3 40c0 4-9 4-9 0l-2-42-3-40 2-24-2-30-8 24-1 24c0 3-5 3-5 0l-3-26 5-28c1-10 10-14 19-16l8-4c1-4 4-6 8-6Z';
/** One hue, light to strong, so a worse area always looks stronger. */
const HEAT = ['rgba(192,197,204,0.12)', '#5A2A18', '#8A3A14', '#B94D12', '#E26312', '#FF8A3D'];

export function BodyMap({ value, onChange }: { value: Partial<Record<SoreArea, number>>; onChange: (a: SoreArea, v: number) => void }) {
  const cycle = (a: SoreArea) => onChange(a, ((value[a] ?? 0) + 1) % 6);
  const fig = (label: string, parts: [SoreArea, string][]) => (
    <View style={{ alignItems: 'center', flex: 1 }}>
      <Svg viewBox="0 0 100 210" width="100%" height={270}>
        <Circle cx={50} cy={17} r={11} fill={c.raised} />
        <Path d={BODY} fill={c.raised} />
        {parts.map(([a, p]) => (
          <G key={a} onPress={() => cycle(a)}><Path d={p} fill={HEAT[value[a] ?? 0]} stroke="rgba(255,255,255,0.25)" strokeWidth={0.6} /></G>
        ))}
      </Svg>
      <T k="label">{label}</T>
    </View>
  );
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', maxWidth: 420, width: '100%', alignSelf: 'center' }}>{fig('Front', FRONT)}{fig('Back', BACK)}</View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 }}><T k="label">None</T>{HEAT.map((h) => <View key={h} style={{ width: 22, height: 9, backgroundColor: h }} />)}<T k="label">Severe</T></View>
      <T k="label" center>{SORE_AREAS.filter((a) => value[a]).map((a) => `${AREA_LABEL[a]} ${value[a]}/5`).join(', ') || 'Tap a muscle to rate its soreness, or use the list below.'}</T>
    </View>
  );
}
