import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Rect, Text as SvgText } from 'react-native-svg';

import { Btn, Chips, Field, go, Grid, Head, IconBtn, List, Note, parseNum, Row, Screen, T } from '@/components/ui';
import { BUILT_IN_RACKS, fmt, fromKg, loadBar, smallestStep, toKg, warmups, type Rack, type Unit } from '@/engine';
import { useDb, useUnit } from '@/store';
import { c, font, useLayout } from '@/theme';

const COLORS: [number, string, string][] = [[25, '#B3261E', '#fff'], [20, '#1E56B8', '#fff'], [15, '#D8A31A', '#111'], [10, '#1E8E4A', '#fff'], [5, '#E9EAEC', '#111'], [2.5, '#3A3D45', '#fff'], [1.25, '#8B929C', '#111']];
const colorOf = (kg: number): [string, string] => {
  const x = COLORS.find(([k]) => kg >= k - 0.01);
  return x ? [x[1], x[2]] : ['#C0C5CC', '#111'];
};
export function BarDrawing({ plates, width, unit, collar }: { plates: { kg: number; count: number }[]; width: number; unit: Unit; collar: boolean }) {
  const list = plates.flatMap((p) => Array.from({ length: p.count }, () => p.kg));
  const W = Math.min(width, 640);
  const H = 170;
  const pw = Math.min(30, (W - 120) / Math.max(5, list.length));
  return (
    <Svg width={W} height={H} accessibilityLabel={`Each side: ${plates.map((p) => `${p.count} times ${fromKg(p.kg, unit)} ${unit}`).join(', ') || 'no plates'}`}>
      <Rect x={0} y={H / 2 - 5} width={84} height={10} fill="#9AA0A8" />
      <Rect x={78} y={H / 2 - 16} width={13} height={32} rx={2} fill="#C0C5CC" />
      <Rect x={90} y={H / 2 - 9} width={W - 96} height={18} rx={2} fill="#80868F" />
      {list.map((kg, i) => {
        const h = Math.max(44, Math.min(150, 48 + Math.sqrt(kg / 25) * 102));
        const [bg, ink] = colorOf(kg);
        const X = 92 + i * (pw + 2);
        return [<Rect key={`r${i}`} x={X} y={(H - h) / 2} width={pw} height={h} rx={3} fill={bg} />, pw >= 17 ? <SvgText key={`t${i}`} x={X + pw / 2} y={H / 2 + 4} fontSize={pw > 24 ? 12 : 10} fontFamily={font.head} fill={ink} textAnchor="middle">{String(fromKg(kg, unit))}</SvgText> : null];
      })}
      {collar ? <Rect x={92 + list.length * (pw + 2)} y={H / 2 - 17} width={16} height={34} rx={3} fill="#E0E3E8" /> : null}
    </Svg>
  );
}

export function useRacks(): Rack[] {
  const mine = useDb().racks;
  return [...BUILT_IN_RACKS.filter((b) => !mine[b.id]), ...Object.values(mine)];
}

export default function Plates() {
  const { kg } = useLocalSearchParams<{ kg?: string }>();
  const u = useUnit();
  const racks = useRacks();
  const { content } = useLayout();
  const [rid, setRid] = useState(racks.find((r) => r.active && !BUILT_IN_RACKS.includes(r))?.id ?? (u === 'lb' ? 'lb' : 'gym'));
  const rack = racks.find((r) => r.id === rid) ?? racks[0];
  const [text, setText] = useState(kg && Number(kg) > 0 ? String(fromKg(Number(kg), u)) : u === 'kg' ? '100' : '225');
  const n = parseNum(text);
  const target = n === undefined ? 0 : toKg(n, u);
  const bad = n === undefined ? 'Enter a weight.' : target > 600 ? `Enter up to ${fmt(600, u)}.` : target < rack.barKg + rack.collarKg * 2 ? `The bar${rack.collarKg ? ' and collars weigh' : ' weighs'} ${fmt(rack.barKg + rack.collarKg * 2, u)}.` : null;
  const l = loadBar(target, rack);
  const step = fromKg(smallestStep(rack), u);
  const bump = (k: number) => setText(String(Math.max(0, Math.round(((n ?? 0) + k) * 100) / 100)));
  return (
    <Screen title="Plate calculator" narrow tint={c.orange}>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
        <Btn title={`-${step}`} kind="soft" onPress={() => bump(-step)} />
        <Field style={{ flex: 1 }} label="Target weight" numeric suffix={u} value={text} onChange={setText} error={bad} />
        <Btn title={`+${step}`} kind="soft" onPress={() => bump(step)} />
      </View>
      <View style={{ alignItems: 'center', backgroundColor: c.bg2, borderWidth: 1, borderColor: c.line, borderRadius: 4, paddingVertical: 14 }}><BarDrawing plates={bad ? [] : l.plates} width={Math.min(640, content - 24)} unit={u} collar={rack.collarKg > 0} /></View>
      <Grid min={100} cells={[{ label: 'Each side', value: bad ? '–' : fmt(l.perSide, u) }, { label: 'On the bar', value: bad ? '–' : fmt(l.achieved, u), color: !bad && l.missing ? c.warn : undefined }, { label: 'Bar', value: fmt(rack.barKg, u) }, ...(rack.collarKg ? [{ label: 'Collars', value: `2 × ${fmt(rack.collarKg, u)}` }] : [])]} />
      {!bad && l.missing ? <Note tone="warn">{fmt(l.missing, u)} cannot be loaded with these plates. The closest lighter weight is shown.</Note> : null}
      {!bad ? <View><Head>Load each side, inside first</Head><List>{l.plates.map((p, i) => <Row key={p.kg} title={`${fmt(p.kg, u)}`} right={<T k="num" size={22}>× {p.count}</T>} last={i === l.plates.length - 1} />)}{!l.plates.length ? <View style={{ padding: 16 }}><T k="small">Just the bar.</T></View> : null}</List></View> : null}
      <View><Head right={<IconBtn name="gear" label="Edit equipment" onPress={() => go('/equipment')} />}>Bar and plates</Head><Chips options={racks.map((r) => ({ v: r.id, label: r.name }))} value={rack.id} onChange={setRid} /></View>
      {!bad && target > 40 ? <View><Head>Warm-up to this weight</Head><List>{warmups(target, rack.barKg, smallestStep(rack)).map((s, i, a) => <Row key={s.kg} title={`${fmt(s.kg, u)} × ${s.reps}`} sub={loadBar(s.kg, rack).plates.map((p) => `${p.count > 1 ? `${p.count}×` : ''}${fromKg(p.kg, u)}`).join(' + ') || 'Empty bar'} last={i === a.length - 1} />)}</List></View> : null}
    </Screen>
  );
}
