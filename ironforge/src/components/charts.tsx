import { useState } from 'react';
import { Pressable, View, type GestureResponderEvent } from 'react-native';
import Svg, { Circle, G, Line, Path, Polygon, Rect, Text as SvgText } from 'react-native-svg';

import { c, font } from '@/theme';
import { T } from './ui';

export interface ChartPoint { x: number; y: number; label: string; note?: string }
export interface Series { id: string; label: string; color: string; points: ChartPoint[]; dots?: boolean; faint?: boolean }

/** Clean axis steps: 1, 2, 2.5 or 5 times a power of ten. */
export function ticks(lo: number, hi: number, n = 4): number[] {
  if (!(hi > lo)) {
    const pad = Math.abs(hi) * 0.1 || 1;
    lo -= pad;
    hi += pad;
  }
  const raw = (hi - lo) / n;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.floor(lo / step) * step; v <= hi + step * 0.999; v += step) out.push(Math.round(v * 1e6) / 1e6);
  return out;
}
const short = (v: number) => (Math.abs(v) >= 10000 ? `${Math.round(v / 100) / 10}k` : Math.abs(v) >= 100 ? String(Math.round(v)) : String(Math.round(v * 100) / 100));

function useWidth(): [number, (e: { nativeEvent: { layout: { width: number } } }) => void] {
  const [w, setW] = useState(0);
  return [w, (e) => setW(Math.floor(e.nativeEvent.layout.width))];
}

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginBottom: 8 }}>
      {items.map((s) => (
        <View key={s.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 14, height: 3, borderRadius: 2, backgroundColor: s.color }} />
          <T k="label" color={c.dim}>{s.label}</T>
        </View>
      ))}
    </View>
  );
}

function Table({ series, unit, onClose }: { series: Series[]; unit: string; onClose: () => void }) {
  const rows = series.flatMap((s) => s.points.map((p) => ({ s: s.label, ...p }))).sort((a, b) => b.x - a.x).slice(0, 120);
  return (
    <View style={{ gap: 2 }}>
      <Pressable onPress={onClose} accessibilityRole="button"><T k="label" color={c.orange}>Show chart</T></Pressable>
      {rows.map((r, i) => (
        <View key={i} style={{ flexDirection: 'row', paddingVertical: 5, borderBottomWidth: 1, borderColor: c.line }}>
          <T k="small" style={{ flex: 1 }}>{r.label}{series.length > 1 ? `, ${r.s}` : ''}</T>
          <T k="small" color={c.text}>{short(r.y)} {unit}{r.note ? `  (${r.note})` : ''}</T>
        </View>
      ))}
    </View>
  );
}

interface LineProps { series: Series[]; unit: string; height?: number; zero?: boolean; area?: boolean; band?: { x: number; lo: number; hi: number; y: number }[]; bandColor?: string; target?: { y: number; label: string }; format?: (y: number) => string; spark?: boolean }
/** Line chart with axes, crosshair, tooltip and a table view. */
export function LineChart({ series: all, unit, height = 210, zero, area, band, bandColor, target, format = short, spark }: LineProps) {
  const [w, onLayout] = useWidth();
  const [at, setAt] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const series = all.filter((s) => s.points.length);
  const pts = series.flatMap((s) => s.points);
  if (!pts.length) return <View style={{ height: spark ? 40 : 110, alignItems: 'center', justifyContent: 'center' }}><T k="small">{spark ? '' : 'Nothing logged in this period yet.'}</T></View>;
  if (table) return <Table series={series} unit={unit} onClose={() => setTable(false)} />;
  const xs = pts.map((p) => p.x).concat(band?.map((b) => b.x) ?? []);
  const ys = pts.map((p) => p.y).concat(band?.flatMap((b) => [b.lo, b.hi]) ?? [], target ? [target.y] : [], zero ? [0] : []);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const T0 = spark ? [Math.min(...ys), Math.max(...ys)] : ticks(Math.min(...ys), Math.max(...ys));
  const y0 = T0[0];
  const y1 = T0[T0.length - 1];
  const L = spark ? 3 : 42;
  const R = spark ? 5 : 14;
  const B = spark ? 4 : 24;
  const top = spark ? 5 : 10;
  const px = (x: number) => (x1 === x0 ? L + (w - L - R) / 2 : L + ((x - x0) / (x1 - x0)) * (w - L - R));
  const py = (y: number) => (y1 === y0 ? height / 2 : top + (1 - (y - y0) / (y1 - y0)) * (height - top - B));
  const path = (p: ChartPoint[]) => p.map((q, i) => `${i ? 'L' : 'M'}${px(q.x).toFixed(1)} ${py(q.y).toFixed(1)}`).join('');
  const near = at === null ? null : series.map((s) => ({ s, p: s.points.reduce((b, q) => (Math.abs(px(q.x) - at) < Math.abs(px(b.x) - at) ? q : b)) })).filter((q) => Math.abs(px(q.p.x) - at) < Math.max(26, w / 12));
  const longest = series.reduce((a, s) => (s.points.length > a.points.length ? s : a), series[0]);
  const step = Math.max(1, Math.ceil(longest.points.length / Math.max(2, Math.floor(w / 84))));
  const labels = longest.points.filter((_, i) => i % step === 0);
  const move = (e: GestureResponderEvent) => setAt(e.nativeEvent.locationX);
  return (
    <View>
      {!spark && series.length > 1 ? <Legend items={series} /> : null}
      <View
        onLayout={onLayout}
        style={{ height }}
        accessible
        accessibilityRole="image"
        accessibilityLabel={series.map((s) => `${s.label}: from ${format(s.points[0].y)} to ${format(s.points[s.points.length - 1].y)} ${unit}`).join('. ')}
        {...(spark ? {} : { onStartShouldSetResponder: () => true, onMoveShouldSetResponder: () => true, onResponderGrant: move, onResponderMove: move, onResponderTerminationRequest: () => true, onPointerMove: (e: any) => setAt(e.nativeEvent.offsetX ?? null), onPointerLeave: () => setAt(null) })}
      >
        {w > 0 ? (
          <Svg width={w} height={height} style={{ pointerEvents: 'none' }}>
            {!spark && T0.map((t) => (
              <G key={t}>
                <Line x1={L} x2={w - R} y1={py(t)} y2={py(t)} stroke="rgba(192,197,204,0.09)" />
                <SvgText x={L - 7} y={py(t) + 4} fontSize={11} fontFamily={font.body} fill={c.mute} textAnchor="end">{format(t)}</SvgText>
              </G>
            ))}
            {!spark && labels.map((p, i) => <SvgText key={i} x={px(p.x)} y={height - 6} fontSize={11} fontFamily={font.body} fill={c.mute} textAnchor={px(p.x) < 60 ? 'start' : px(p.x) > w - 50 ? 'end' : 'middle'}>{p.label}</SvgText>)}
            {band?.length ? <Path d={`${band.map((b, i) => `${i ? 'L' : 'M'}${px(b.x)} ${py(b.hi)}`).join('')}${[...band].reverse().map((b) => `L${px(b.x)} ${py(b.lo)}`).join('')}Z`} fill={bandColor ?? c.silver} opacity={0.13} /> : null}
            {band?.length ? <Path d={band.map((b, i) => `${i ? 'L' : 'M'}${px(b.x)} ${py(b.y)}`).join('')} stroke={bandColor ?? c.silver} strokeWidth={1.5} strokeDasharray="4 5" fill="none" /> : null}
            {target ? <G><Line x1={L} x2={w - R} y1={py(target.y)} y2={py(target.y)} stroke={c.silver} strokeWidth={1} opacity={0.6} /><SvgText x={w - R} y={py(target.y) - 5} fontSize={11} fontFamily={font.medium} fill={c.silver} textAnchor="end">{target.label}</SvgText></G> : null}
            {series.map((s) => (
              <G key={s.id} opacity={s.faint ? 0.45 : 1}>
                {area || spark ? <Path d={`${path(s.points)}L${px(s.points[s.points.length - 1].x)} ${height - B}L${px(s.points[0].x)} ${height - B}Z`} fill={s.color} opacity={0.1} /> : null}
                <Path d={path(s.points)} stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" fill="none" />
                {s.dots || s.points.length === 1 ? s.points.map((p, i) => <Circle key={i} cx={px(p.x)} cy={py(p.y)} r={4} fill={s.color} stroke={c.card} strokeWidth={2} />) : <Circle cx={px(s.points[s.points.length - 1].x)} cy={py(s.points[s.points.length - 1].y)} r={4.5} fill={s.color} stroke={c.card} strokeWidth={2} />}
              </G>
            ))}
            {near?.length ? <Line x1={px(near[0].p.x)} x2={px(near[0].p.x)} y1={top} y2={height - B} stroke={c.silver} opacity={0.35} /> : null}
            {near?.map((q) => <Circle key={q.s.id} cx={px(q.p.x)} cy={py(q.p.y)} r={5.5} fill={q.s.color} stroke="#fff" strokeWidth={2} />)}
          </Svg>
        ) : null}
        {near?.length ? (
          <View style={{ position: 'absolute', top: 2, left: Math.max(0, Math.min(w - 170, px(near[0].p.x) - 85)), width: 170, backgroundColor: c.raised, borderWidth: 1, borderColor: c.lineStrong, borderRadius: 4, padding: 8, pointerEvents: 'none' }}>
            <T k="label">{near[0].p.label}</T>
            {near.map((q) => (
              <View key={q.s.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: q.s.color }} />
                <T k="small" color={c.text} numberOfLines={1}>{format(q.p.y)} {unit}{q.p.note ? ` · ${q.p.note}` : ''}</T>
              </View>
            ))}
          </View>
        ) : null}
      </View>
      {!spark ? <Pressable onPress={() => setTable(true)} accessibilityRole="button" hitSlop={8} style={{ alignSelf: 'flex-end' }}><T k="label">Show as table ({unit})</T></Pressable> : null}
    </View>
  );
}

/** Columns from one baseline, tap or hover for the value. */
export function BarChart({ data, unit, height = 180, color = c.orange, format = short, target }: { data: { label: string; y: number; color?: string; note?: string }[]; unit: string; height?: number; color?: string; format?: (y: number) => string; target?: number }) {
  const [w, onLayout] = useWidth();
  const [on, setOn] = useState<number | null>(null);
  if (!data.length) return <View style={{ height: 100, alignItems: 'center', justifyContent: 'center' }}><T k="small">Nothing logged in this period yet.</T></View>;
  const T0 = ticks(0, Math.max(...data.map((d) => d.y), target ?? 0, 1));
  const top = T0[T0.length - 1];
  const L = 42;
  const B = 24;
  const slot = (w - L - 6) / data.length;
  const bw = Math.min(24, Math.max(2, slot - 4));
  const py = (y: number) => 10 + (1 - y / top) * (height - 10 - B);
  const step = Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor((w - L) / 62))));
  const max = data.reduce((a, d, i) => (d.y > data[a].y ? i : a), 0);
  return (
    <View onLayout={onLayout} style={{ height }} accessible accessibilityLabel={`Bar chart, ${unit}. ${data.slice(-8).map((d) => `${d.label} ${format(d.y)}`).join(', ')}`}>
      {w > 0 ? (
        <Svg width={w} height={height}>
          {T0.map((t) => (
            <G key={t}>
              <Line x1={L} x2={w} y1={py(t)} y2={py(t)} stroke="rgba(192,197,204,0.09)" />
              <SvgText x={L - 7} y={py(t) + 4} fontSize={11} fontFamily={font.body} fill={c.mute} textAnchor="end">{format(t)}</SvgText>
            </G>
          ))}
          {data.map((d, i) => {
            const x = L + slot * i + (slot - bw) / 2;
            const y = py(d.y);
            const h = height - B - y;
            const r = Math.min(4, bw / 2, h);
            return h > 0.5 ? <Path key={i} d={`M${x} ${height - B}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + bw - r}Q${x + bw} ${y} ${x + bw} ${y + r}V${height - B}Z`} fill={d.color ?? color} opacity={on === null || on === i ? 1 : 0.45} /> : null;
          })}
          {target ? <Line x1={L} x2={w} y1={py(target)} y2={py(target)} stroke={c.silver} opacity={0.6} /> : null}
          {data.map((d, i) => (i % step === 0 ? <SvgText key={i} x={L + slot * i + slot / 2} y={height - 6} fontSize={11} fontFamily={font.body} fill={c.mute} textAnchor="middle">{d.label}</SvgText> : null))}
          <SvgText x={L + slot * (on ?? max) + slot / 2} y={Math.max(11, py(data[on ?? max].y) - 5)} fontSize={12} fontFamily={font.strong} fill={c.text} textAnchor={(on ?? max) > data.length * 0.85 ? 'end' : 'middle'}>{`${format(data[on ?? max].y)}${on !== null ? ` ${unit}` : ''}`}</SvgText>
          {data.map((d, i) => <Rect key={i} x={L + slot * i} y={0} width={slot} height={height} fill="transparent" onPress={() => setOn(on === i ? null : i)} {...({ onMouseEnter: () => setOn(i), onMouseLeave: () => setOn(null) } as object)} />)}
        </Svg>
      ) : null}
    </View>
  );
}

/** Share of a whole: one segmented bar with labels below. */
export function ShareBar({ data, height = 16 }: { data: { label: string; value: number; color: string; text?: string }[]; height?: number }) {
  const total = data.reduce((a, d) => a + d.value, 0);
  if (!total) return <T k="small">Nothing logged in this period yet.</T>;
  return (
    <View style={{ gap: 10 }} accessible accessibilityLabel={data.map((d) => `${d.label} ${Math.round((d.value / total) * 100)}%`).join(', ')}>
      <View style={{ flexDirection: 'row', height, gap: 2 }}>
        {data.filter((d) => d.value > 0).map((d) => <View key={d.label} style={{ flex: d.value, backgroundColor: d.color, borderRadius: 2 }} />)}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: 6 }}>
        {data.map((d) => (
          <View key={d.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
            <View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: d.color }} />
            <T k="small">{d.label} <T k="small" color={c.text}>{Math.round((d.value / total) * 100)}%</T>{d.text ? ` ${d.text}` : ''}</T>
          </View>
        ))}
      </View>
    </View>
  );
}

export function Radar({ axes, size = 250, color = c.orange }: { axes: { label: string; value: number }[]; size?: number; color?: string }) {
  const R = size / 2 - 40;
  const cx = size / 2 + 20;
  const cy = size / 2;
  const pt = (i: number, v: number): [number, number] => {
    const a = (i / axes.length) * Math.PI * 2 - Math.PI / 2;
    return [cx + Math.cos(a) * R * v, cy + Math.sin(a) * R * v];
  };
  const poly = (v: (i: number) => number) => axes.map((_, i) => pt(i, v(i)).map((q) => q.toFixed(1)).join(',')).join(' ');
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={axes.map((a) => `${a.label} ${Math.round(a.value * 100)}%`).join(', ')} style={{ alignItems: 'center' }}>
      <Svg width={size + 40} height={size}>
        {[0.25, 0.5, 0.75, 1].map((v) => <Polygon key={v} points={poly(() => v)} fill="none" stroke="rgba(192,197,204,0.14)" />)}
        {axes.map((_, i) => { const [x, y] = pt(i, 1); return <Line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="rgba(192,197,204,0.14)" />; })}
        <Polygon points={poly((i) => Math.max(0.03, Math.min(1, axes[i].value)))} fill={color} fillOpacity={0.2} stroke={color} strokeWidth={2} strokeLinejoin="round" />
        {axes.map((a, i) => { const [x, y] = pt(i, Math.max(0.03, Math.min(1, a.value))); return <Circle key={i} cx={x} cy={y} r={4} fill={color} stroke={c.card} strokeWidth={2} />; })}
        {axes.map((a, i) => { const [x, y] = pt(i, 1.2); return <SvgText key={i} x={x} y={y + 4} fontSize={12} fontFamily={font.medium} fill={c.dim} textAnchor="middle">{a.label}</SvgText>; })}
      </Svg>
    </View>
  );
}

export function Ring({ value, size = 92, color = c.orange, label, sub, stroke = 7 }: { value: number | null; size?: number; color?: string; label: string; sub?: string; stroke?: number }) {
  const r = (size - stroke) / 2;
  const C = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value ?? 0));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessible accessibilityLabel={`${label}${sub ? `, ${sub}` : ''}`}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.09)" strokeWidth={stroke} fill="none" />
        {value !== null && v > 0 ? <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${C * v} ${C}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} /> : null}
      </Svg>
      <T k="num" size={size * 0.27}>{label}</T>
      {sub ? <T k="label" style={{ fontSize: 11 }}>{sub}</T> : null}
    </View>
  );
}
