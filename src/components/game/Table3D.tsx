import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';

import { BALL_VALUES, COLOUR_ORDER, type BallId, type FrameState } from '@/engine';
import { NATIVE_DRIVER } from '@/hooks/useCloseRequest';
import { useApp } from '@/store';
import { radius, useTheme } from '@/theme';

import { BALL_IMAGES } from './ballImages';
import { pocketFor, project, RED_SPOTS, SPOTS, TABLE_PICTURE } from './tableCamera';

interface Table3DProps {
  state: FrameState;
  width: number;
}

/** Height of the table picture at a given width. */
export function tableHeight(width: number): number {
  return Math.round((width * TABLE_PICTURE.height) / TABLE_PICTURE.width);
}

interface Drop {
  key: number;
  ball: BallId;
  from: readonly [number, number];
}

/** Balls are drawn a little larger than life so they read on a phone. */
const BOOST = 2.05;

/**
 * The table as it stands: which balls are still up, on their spots. Reds are
 * shown in the pack, since a scoreboard does not know where they have rolled.
 */
export function Table3D({ state, width }: Table3DProps) {
  const theme = useTheme();
  const animation = useApp((s) => s.settings.animation);
  const height = tableHeight(width);
  const [drops, setDrops] = useState<Drop[]>([]);
  const previous = useRef({ reds: state.redsRemaining, balls: state.breakBalls.length });
  const nextKey = useRef(1);

  const { redsRemaining, breakBalls } = state;
  useEffect(() => {
    const before = previous.current;
    previous.current = { reds: redsRemaining, balls: breakBalls.length };
    if (animation === 'off' || breakBalls.length !== before.balls + 1) return;
    const ball = breakBalls[breakBalls.length - 1];
    if (ball === 'free') return;
    const from = ball === 'red' ? (RED_SPOTS[RED_SPOTS.length - Math.min(RED_SPOTS.length, before.reds)] ?? RED_SPOTS[0]) : SPOTS[ball];
    const drop = { key: nextKey.current++, ball, from };
    setDrops((list) => [...list.slice(-2), drop]);
  }, [animation, breakBalls, redsRemaining]);

  const onlyBlack = state.phase === 'respot' || state.phase === 'blackOnly';
  const colours = onlyBlack ? (['black'] as const) : COLOUR_ORDER.filter((colour) => state.colours.includes(colour));
  const standing: { id: string; ball: BallId; at: readonly [number, number] }[] = [
    // The pack is drawn from the front of the triangle, as many rows as the reds need.
    ...RED_SPOTS.slice(RED_SPOTS.length - Math.min(RED_SPOTS.length, redsRemaining)).map((at, i) => ({ id: `red${i}`, ball: 'red' as BallId, at })),
    ...colours.map((colour) => ({ id: colour, ball: colour as BallId, at: SPOTS[colour] })),
  ].sort((a, b) => a.at[1] - b.at[1]);

  return (
    <View
      accessible
      accessibilityLabel={`Table: ${redsRemaining} reds and ${state.colours.length} colours left`}
      testID="table-3d"
      style={[styles.frame, { width, height, borderColor: theme.border }]}>
      <Image source={require('../../../assets/render/table.jpg')} style={styles.picture} resizeMode="stretch" />
      {standing.map(({ id, ball, at }) => {
        const p = project(at[0], at[1]);
        const size = p.size * width * BOOST;
        return (
          <View key={id} style={{ position: 'absolute', left: p.x * width - size / 2, top: p.y * height - size / 2 - size * 0.12 }}>
            <View style={[styles.shadow, { width: size * 1.05, height: size * 0.42, top: size * 0.7, left: size * 0.06, borderRadius: size }]} />
            <Image source={BALL_IMAGES[ball]} style={{ width: size, height: size }} />
          </View>
        );
      })}
      {drops.map((drop) => (
        <PottedBall
          key={drop.key}
          drop={drop}
          width={width}
          height={height}
          onDone={() => setDrops((list) => list.filter((d) => d.key !== drop.key))}
        />
      ))}
    </View>
  );
}

/** Rolls from its spot to a pocket, drops, and the points rise from the pocket. */
function PottedBall({ drop, width, height, onDone }: { drop: Drop; width: number; height: number; onDone: () => void }) {
  const [value] = useState(() => new Animated.Value(0));
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    Animated.sequence([
      Animated.timing(value, { toValue: 1, duration: 520, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE_DRIVER }),
      Animated.timing(value, { toValue: 2, duration: 620, useNativeDriver: NATIVE_DRIVER }),
    ]).start(() => done.current());
  }, [value]);

  const target = pocketFor(drop.ball, drop.from, drop.key);
  const a = project(drop.from[0], drop.from[1]);
  const b = project(target[0], target[1], 0.4);
  const size = a.size * width * BOOST;
  const dx = (b.x - a.x) * width;
  const dy = (b.y - a.y) * height;

  return (
    <>
      <Animated.View
        style={{
          position: 'absolute',
          left: a.x * width - size / 2,
          top: a.y * height - size / 2,
          opacity: value.interpolate({ inputRange: [0, 0.92, 1, 2], outputRange: [1, 1, 0, 0] }),
          transform: [
            { translateX: value.interpolate({ inputRange: [0, 1, 2], outputRange: [0, dx, dx] }) },
            { translateY: value.interpolate({ inputRange: [0, 1, 2], outputRange: [0, dy, dy] }) },
            { scale: value.interpolate({ inputRange: [0, 0.88, 1, 2], outputRange: [1, b.size / a.size, 0.45, 0.45] }) },
            { rotate: value.interpolate({ inputRange: [0, 1, 2], outputRange: ['0deg', '40deg', '40deg'] }) },
          ],
        }}>
        <Image source={BALL_IMAGES[drop.ball]} style={{ width: size, height: size }} />
      </Animated.View>
      <Animated.Text
        style={[
          styles.points,
          {
            left: Math.min(width - 44, Math.max(4, b.x * width - 20)),
            top: Math.min(height - 24, Math.max(2, b.y * height - 12)),
            opacity: value.interpolate({ inputRange: [0, 0.95, 1.1, 1.7, 2], outputRange: [0, 0, 1, 1, 0] }),
            transform: [{ translateY: value.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 0, b.y < 0.5 ? 12 : -18] }) }],
          },
        ]}>
        +{BALL_VALUES[drop.ball]}
      </Animated.Text>
    </>
  );
}

const styles = StyleSheet.create({
  frame: { borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, backgroundColor: '#0C0F0E' },
  picture: { position: 'absolute', width: '100%', height: '100%' },
  shadow: { position: 'absolute', backgroundColor: 'rgba(0,0,0,0.42)' },
  points: {
    position: 'absolute',
    width: 40,
    textAlign: 'center',
    color: '#F6D98A',
    fontSize: 18,
    fontWeight: '900',
    textShadowColor: '#000',
    textShadowRadius: 5,
    textShadowOffset: { width: 0, height: 1 },
  },
});
