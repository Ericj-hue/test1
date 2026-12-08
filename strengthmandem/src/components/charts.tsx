import { tapPoint } from './tap';
import { useState, type ReactNode } from 'react';
import { Pressable, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Polygon, Rect, Stop, Text as SvgText } from 'react-native-svg';

import { formatDate } from '@/lib/dates';
import { color, series as palette } from '@/theme';

import { T } from './ui';

function useWidth(initial = 320) {
  const [width, setWidth] = useState(initial);
  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w > 0 && w !== width) setWidth(w);
  };
  return { width, onLayout };
}

function niceTicks(min: number, max: number, count = 4): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [];
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(Number(v.toFixed(6)));
  return out;
}

/** Up to two decimals, trailing zeros trimmed, so close ticks (71.5, 72, 72.5) stay distinct. */
const fmtTick = (v: number) => String(Number(v.toFixed(Math.abs(v) >= 1000 ? 0 : 2)) || 0);

const PAD = { l: 40, r: 12, t: 12, b: 24 };

export interface Series {
  name: string;
  points: { x: number; y: number }[];
  color?: string;
  dashed?: boolean;
  dots?: boolean;
}

/** Time-series line chart. x values are timestamps (ms). */
export function LineChart({ series, height = 180, yUnit, area = true, empty, inspectable = true }: { series: Series[]; height?: number; yUnit?: string; area?: boolean; empty?: string; /** false inside a tappable card, so taps go to the card */ inspectable?: boolean }) {
  const { width, onLayout } = useWidth();
  const [active, setActive] = useState<{ x: number; y: number; s: string } | null>(null);
  const all = series.flatMap((s) => s.points);
  if (all.length < 2) return <ChartEmpty text={empty ?? 'Not enough data to draw this chart yet.'} height={height} />;
  const xs = all.map((p) => p.x);
  const ys = all.map((p) => p.y);
  const yPad = (Math.max(...ys) - Math.min(...ys)) * 0.12 || Math.max(...ys) * 0.05 || 1;
  const [y0, y1] = [Math.min(...ys) - yPad, Math.max(...ys) + yPad];
  const [x0, x1] = [Math.min(...xs), Math.max(...xs) === Math.min(...xs) ? Math.min(...xs) + 1 : Math.max(...xs)];
  const w = width - PAD.l - PAD.r;
  const h = height - PAD.t - PAD.b;
  const sx = (x: number) => PAD.l + ((x - x0) / (x1 - x0)) * w;
  const sy = (y: number) => PAD.t + h - ((y - y0) / (y1 - y0)) * h;
  const ticks = niceTicks(y0, y1);
  const xTicks = [x0, (x0 + x1) / 2, x1];
  return (
    <View onLayout={onLayout} style={{ height }}>
      <Svg width={width} height={height}>
        <Defs>
          <LinearGradient id="area" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={color.cyan} stopOpacity={0.22} />
            <Stop offset="1" stopColor={color.cyan} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        {ticks.map((t) => (
          <G key={t}>
            <Line x1={PAD.l} x2={width - PAD.r} y1={sy(t)} y2={sy(t)} stroke={color.line} strokeWidth={1} />
            <SvgText x={PAD.l - 6} y={sy(t) + 4} fontSize={10} fill={color.textMuted} textAnchor="end">{fmtTick(t)}</SvgText>
          </G>
        ))}
        {xTicks.map((t, i) => (
          <SvgText key={i} x={sx(t)} y={height - 6} fontSize={10} fill={color.textMuted} textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}>{formatDate(new Date(t))}</SvgText>
        ))}
        {series.map((s, si) => {
          const pts = [...s.points].sort((a, b) => a.x - b.x);
          if (!pts.length) return null;
          const c = s.color ?? palette[si % palette.length];
          const d = pts.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x)},${sy(p.y)}`).join(' ');
          return (
            <G key={s.name}>
              {area && si === 0 && pts.length > 1 && <Path d={`${d} L${sx(pts[pts.length - 1].x)},${PAD.t + h} L${sx(pts[0].x)},${PAD.t + h} Z`} fill="url(#area)" />}
              <Path d={d} stroke={c} strokeWidth={2} fill="none" strokeDasharray={s.dashed ? '5 4' : undefined} />
              {(s.dots ?? true) && pts.map((p, i) => <Circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={3} fill={color.obsidian} stroke={c} strokeWidth={1.5} />)}
            </G>
          );
        })}
        {active && (
          <G>
            <Line x1={sx(active.x)} x2={sx(active.x)} y1={PAD.t} y2={PAD.t + h} stroke={color.titanium} strokeWidth={1} strokeDasharray="3 3" />
            <Circle cx={sx(active.x)} cy={sy(active.y)} r={5} fill={color.cyan} />
          </G>
        )}
      </Svg>
      {inspectable && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Chart: tap to inspect a value"
          style={{ position: 'absolute', left: PAD.l, right: PAD.r, top: 0, bottom: PAD.b }}
          onPress={(e) => {
            const [tx] = tapPoint(e);
            if (!Number.isFinite(tx) || !w) return;
            const x = x0 + (tx / w) * (x1 - x0);
            let best: { x: number; y: number; s: string } | null = null;
            for (const s of series) for (const p of s.points) if (!best || Math.abs(p.x - x) < Math.abs(best.x - x)) best = { ...p, s: s.name };
            setActive(best);
          }}
        />
      )}
      {active && (
        <View style={{ position: 'absolute', top: 0, right: PAD.r, backgroundColor: color.graphiteRaised, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 4 }}>
          <T v="small" style={{ color: color.text }}>{`${formatDate(new Date(active.x))} · ${fmtTick(active.y)}${yUnit ? ' ' + yUnit : ''}`}</T>
        </View>
      )}
    </View>
  );
}

/** Scatter plot with an optional fitted line and prediction band. */
export function ScatterChart({
  points,
  height = 220,
  line,
  band,
  xLabel,
  yLabel,
  hLine,
  groups,
}: {
  points: { x: number; y: number; group?: number }[];
  height?: number;
  line?: (x: number) => number;
  band?: (x: number) => number;
  xLabel?: string;
  yLabel?: string;
  hLine?: { y: number; label: string };
  groups?: string[];
}) {
  const { width, onLayout } = useWidth();
  if (!points.length) return <ChartEmpty text="No data points yet." height={height} />;
  const xs = points.map((p) => p.x);
  const ys = [...points.map((p) => p.y), ...(hLine ? [hLine.y] : [])];
  const xr = Math.max(...xs) - Math.min(...xs) || 10;
  const [x0, x1] = [Math.min(...xs) - xr * 0.08, Math.max(...xs) + xr * 0.25];
  const yr = Math.max(...ys) - Math.min(...ys) || 0.2;
  const [y0, y1] = [Math.max(0, Math.min(...ys) - yr * 0.15), Math.max(...ys) + yr * 0.15];
  const w = width - PAD.l - PAD.r;
  const h = height - PAD.t - PAD.b - 10;
  const sx = (x: number) => PAD.l + ((x - x0) / (x1 - x0)) * w;
  const sy = (y: number) => PAD.t + h - ((y - y0) / (y1 - y0)) * h;
  const clampY = (y: number) => Math.max(PAD.t, Math.min(PAD.t + h, sy(y)));
  const steps = 24;
  const lx = Array.from({ length: steps + 1 }, (_, i) => x0 + ((x1 - x0) * i) / steps);
  return (
    <View onLayout={onLayout} style={{ height }}>
      <Svg width={width} height={height}>
        {niceTicks(y0, y1).map((t) => (
          <G key={`y${t}`}>
            <Line x1={PAD.l} x2={width - PAD.r} y1={sy(t)} y2={sy(t)} stroke={color.line} />
            <SvgText x={PAD.l - 6} y={sy(t) + 4} fontSize={10} fill={color.textMuted} textAnchor="end">{fmtTick(t)}</SvgText>
          </G>
        ))}
        {niceTicks(x0, x1, 5).map((t) => (
          <SvgText key={`x${t}`} x={sx(t)} y={PAD.t + h + 14} fontSize={10} fill={color.textMuted} textAnchor="middle">{fmtTick(t)}</SvgText>
        ))}
        {line && band && (
          <Polygon
            points={[...lx.map((x) => `${sx(x)},${clampY(line(x) + band(x))}`), ...[...lx].reverse().map((x) => `${sx(x)},${clampY(line(x) - band(x))}`)].join(' ')}
            fill={color.cyanSoft}
          />
        )}
        {line && <Path d={lx.map((x, i) => `${i ? 'L' : 'M'}${sx(x)},${clampY(line(x))}`).join(' ')} stroke={color.cyan} strokeWidth={2} fill="none" />}
        {hLine && (
          <G>
            <Line x1={PAD.l} x2={width - PAD.r} y1={sy(hLine.y)} y2={sy(hLine.y)} stroke={color.warning} strokeDasharray="4 4" />
            <SvgText x={width - PAD.r} y={sy(hLine.y) - 4} fontSize={10} fill={color.warning} textAnchor="end">{hLine.label}</SvgText>
          </G>
        )}
        {points.map((p, i) => (
          <Circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={4} fill={palette[(p.group ?? 0) % palette.length]} fillOpacity={0.85} stroke={color.obsidian} />
        ))}
        {xLabel && <SvgText x={width - PAD.r} y={height - 2} fontSize={10} fill={color.textDim} textAnchor="end">{xLabel}</SvgText>}
        {yLabel && <SvgText x={4} y={10} fontSize={10} fill={color.textDim}>{yLabel}</SvgText>}
      </Svg>
      {groups && groups.length > 1 && (
        <View style={{ flexDirection: 'row', gap: 12, position: 'absolute', top: 0, right: PAD.r }}>
          {groups.map((g, i) => (
            <View key={g} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: palette[i % palette.length] }} />
              <T v="small">{g}</T>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

export function BarChart({ bars, height = 160, unit, highlightLast }: { bars: { label: string; value: number; color?: string }[]; height?: number; unit?: string; highlightLast?: boolean }) {
  const { width, onLayout } = useWidth();
  if (!bars.length) return <ChartEmpty text="No data yet." height={height} />;
  const max = Math.max(...bars.map((b) => b.value), 1);
  const w = width - PAD.l - PAD.r;
  const h = height - PAD.t - PAD.b;
  const bw = Math.min(28, (w / bars.length) * 0.6);
  const ticks = niceTicks(0, max, 3);
  return (
    <View onLayout={onLayout} style={{ height }}>
      <Svg width={width} height={height}>
        {ticks.map((t) => (
          <G key={t}>
            <Line x1={PAD.l} x2={width - PAD.r} y1={PAD.t + h - (t / max) * h} y2={PAD.t + h - (t / max) * h} stroke={color.line} />
            <SvgText x={PAD.l - 6} y={PAD.t + h - (t / max) * h + 4} fontSize={10} fill={color.textMuted} textAnchor="end">{t >= 1000 ? `${(t / 1000).toFixed(t % 1000 ? 1 : 0)}k` : fmtTick(t)}</SvgText>
          </G>
        ))}
        {bars.map((b, i) => {
          const cx = PAD.l + (w / bars.length) * (i + 0.5);
          const bh = (b.value / max) * h;
          const last = highlightLast && i === bars.length - 1;
          return (
            <G key={i}>
              <Rect x={cx - bw / 2} y={PAD.t + h - bh} width={bw} height={Math.max(bh, 1)} rx={3} fill={b.color ?? (last ? color.cyan : color.blue)} fillOpacity={last ? 1 : 0.75} />
              {(bars.length <= 8 || i % Math.ceil(bars.length / 8) === 0) && (
                <SvgText x={cx} y={height - 6} fontSize={10} fill={color.textMuted} textAnchor="middle">{b.label}</SvgText>
              )}
            </G>
          );
        })}
      </Svg>
      {unit ? <T v="small" style={{ position: 'absolute', top: 0, left: 0 }}>{unit}</T> : null}
    </View>
  );
}

export function Sparkline({ values, width = 80, height = 28, tint = color.cyan }: { values: number[]; width?: number; height?: number; tint?: string }) {
  if (values.length < 2) return <View style={{ width, height }} />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${(i / (values.length - 1)) * width},${height - 2 - ((v - min) / (max - min || 1)) * (height - 4)}`).join(' ');
  return (
    <Svg width={width} height={height}>
      <Path d={d} stroke={tint} strokeWidth={1.6} fill="none" />
    </Svg>
  );
}

/** 2D bar path of one or more reps (normalised coordinates, y down). */
export function BarPathPlot({ paths, height = 220, scale }: { paths: { points: { x: number; y: number }[]; name: string }[]; height?: number; scale?: number | null }) {
  const { width, onLayout } = useWidth();
  const all = paths.flatMap((p) => p.points);
  if (all.length < 2) return <ChartEmpty text="Track the bar on at least two frames to draw its path." height={height} />;
  const xs = all.map((p) => p.x);
  const ys = all.map((p) => p.y);
  const range = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * 1.2 || 0.1;
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2;
  const cy = (Math.max(...ys) + Math.min(...ys)) / 2;
  const size = Math.min(width, height);
  const ox = (width - size) / 2;
  const sx = (x: number) => ox + ((x - cx) / range + 0.5) * size;
  const sy = (y: number) => ((y - cy) / range + 0.5) * size;
  return (
    <View onLayout={onLayout} style={{ height: size }}>
      <Svg width={width} height={size}>
        {[0.25, 0.5, 0.75].map((f) => (
          <G key={f}>
            <Line x1={ox + f * size} x2={ox + f * size} y1={0} y2={size} stroke={color.line} />
            <Line x1={ox} x2={ox + size} y1={f * size} y2={f * size} stroke={color.line} />
          </G>
        ))}
        <Line x1={sx(cx)} x2={sx(cx)} y1={0} y2={size} stroke={color.lineStrong} strokeDasharray="4 4" />
        {paths.map((p, i) => {
          const c = palette[i % palette.length];
          const pts = p.points;
          return (
            <G key={p.name}>
              <Path d={pts.map((q, j) => `${j ? 'L' : 'M'}${sx(q.x)},${sy(q.y)}`).join(' ')} stroke={c} strokeWidth={2} fill="none" />
              {pts.length > 0 && <Circle cx={sx(pts[0].x)} cy={sy(pts[0].y)} r={4} fill={c} />}
              {pts.length > 1 && <Rect x={sx(pts[pts.length - 1].x) - 3} y={sy(pts[pts.length - 1].y) - 3} width={6} height={6} fill={c} />}
            </G>
          );
        })}
        {scale ? <SvgText x={ox + 4} y={size - 6} fontSize={10} fill={color.textMuted}>{`grid ≈ ${((range * scale * 100) / 4).toFixed(1)} cm`}</SvgText> : null}
      </Svg>
    </View>
  );
}

export function ChartEmpty({ text, height = 120 }: { text: string; height?: number }) {
  return (
    <View style={{ height: Math.min(height, 120), alignItems: 'center', justifyContent: 'center', borderRadius: 8, borderWidth: 1, borderStyle: 'dashed', borderColor: color.line }}>
      <T v="small" style={{ textAlign: 'center', paddingHorizontal: 16 }}>{text}</T>
    </View>
  );
}

export function Legend({ items }: { items: { label: string; color: string; dashed?: boolean }[] }): ReactNode {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
      {items.map((i) => (
        <View key={i.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 14, height: 2, backgroundColor: i.color, opacity: i.dashed ? 0.6 : 1 }} />
          <T v="small">{i.label}</T>
        </View>
      ))}
    </View>
  );
}
