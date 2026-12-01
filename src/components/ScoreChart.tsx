import { useState } from 'react';
import { StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { AppText } from '@/components/ui/AppText';
import { formatClock, type MatchConfig, type ScorePoint } from '@/engine';
import { space, tabular, useTheme } from '@/theme';

interface ScoreChartProps {
  config: MatchConfig;
  timeline: ScorePoint[];
  winnerId: string | null;
  width: number;
}

/** Checked for colour-blind separation on the dark and light surfaces. */
const PAIR = ['#3E8EF7', '#B8862B'];
const HEIGHT = 170;
const LEFT = 34;
const BOTTOM = 22;

/** How the score built up during a frame. Touch it to read any moment. */
export function ScoreChart({ config, timeline, winnerId, width }: ScoreChartProps) {
  const theme = useTheme();
  const [picked, setPicked] = useState<number | null>(null);
  const players = config.players;
  const pair = players.length === 2;

  // With many players the winner stands out and the rest stay grey.
  const colour = (id: string, index: number) => (pair ? PAIR[index] : id === winnerId ? PAIR[1] : theme.textMuted);

  const end = Math.max(1, timeline[timeline.length - 1].seconds);
  const high = Math.max(10, ...timeline.flatMap((p) => Object.values(p.points)));
  const top = Math.ceil(high / 20) * 20;
  const plotW = width - LEFT - 8;
  const plotH = HEIGHT - BOTTOM - 8;
  const x = (seconds: number) => LEFT + (seconds / end) * plotW;
  const y = (points: number) => 8 + plotH - (points / top) * plotH;
  const path = (id: string) =>
    timeline.map((p, i) => `${i === 0 ? 'M' : `L${x(p.seconds)} ${y(timeline[i - 1].points[id])}L`}${x(p.seconds)} ${y(p.points[id])}`).join('');

  const touch = (event: GestureResponderEvent) => {
    const seconds = ((event.nativeEvent.locationX - LEFT) / plotW) * end;
    let best = 0;
    timeline.forEach((p, i) => {
      if (Math.abs(p.seconds - seconds) <= Math.abs(timeline[best].seconds - seconds)) best = i;
    });
    setPicked(best);
  };
  const at = timeline[picked ?? timeline.length - 1];

  return (
    <View style={styles.wrap}>
      <View
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={touch}
        onResponderMove={touch}
        accessible
        accessibilityLabel={`Score over time. ${players.map((p) => `${p.name} ${at.points[p.id]}`).join(', ')}`}>
        <View style={styles.through}>
          <Svg width={width} height={HEIGHT}>
            {[0, top / 2, top].map((v) => (
              <Line key={v} x1={LEFT} x2={width - 8} y1={y(v)} y2={y(v)} stroke={theme.border} strokeWidth={1} />
            ))}
            {players.map((p, i) => (
              <Path key={p.id} d={path(p.id)} stroke={colour(p.id, i)} strokeWidth={2} fill="none" strokeLinejoin="round" />
            ))}
            {picked !== null ? <Line x1={x(at.seconds)} x2={x(at.seconds)} y1={8} y2={8 + plotH} stroke={theme.textDim} strokeWidth={1} /> : null}
            {players.map((p, i) => (
              <Circle key={p.id} cx={x(at.seconds)} cy={y(at.points[p.id])} r={4.5} fill={colour(p.id, i)} stroke={theme.surfaceSolid} strokeWidth={2} />
            ))}
          </Svg>
          {[0, top / 2, top].map((v) => (
            <AppText key={v} style={[styles.axis, tabular, { top: y(v) - 8, color: theme.textMuted }]} maxFontSizeMultiplier={1}>{v}</AppText>
          ))}
          <AppText style={[styles.time, tabular, { left: LEFT, color: theme.textMuted }]} maxFontSizeMultiplier={1}>0:00</AppText>
          <AppText style={[styles.time, tabular, { right: 8, color: theme.textMuted }]} maxFontSizeMultiplier={1}>{formatClock(end * 1000)}</AppText>
        </View>
      </View>
      <View style={styles.legend}>
        <AppText variant="caption" tone="muted" style={tabular}>{picked === null ? 'Final' : formatClock(at.seconds * 1000)}</AppText>
        {players.map((p, i) => (
          <View key={p.id} style={styles.key}>
            <View style={[styles.swatch, { backgroundColor: colour(p.id, i) }]} />
            <AppText variant="caption" style={tabular}>{p.name} {at.points[p.id]}</AppText>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  through: { pointerEvents: 'none' },
  axis: { position: 'absolute', left: 0, width: LEFT - 8, textAlign: 'right', fontSize: 11, lineHeight: 16 },
  time: { position: 'absolute', bottom: 0, fontSize: 11, lineHeight: 16 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, alignItems: 'center' },
  key: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 14, height: 3, borderRadius: 2 },
});
