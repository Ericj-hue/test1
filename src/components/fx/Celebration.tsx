import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Portal } from '@/components/ui/Portal';
import { NATIVE_DRIVER } from '@/hooks/useCloseRequest';
import { useApp } from '@/store';
import { gradient, tabular } from '@/theme';

import { scatter } from './Dust';

export interface CelebrationInfo {
  /** Changes for every celebration, so the same one can play twice. */
  key: number;
  kind: 'fifty' | 'century' | 'maximum' | 'frame';
  title: string;
  name: string;
}

const LENGTH = { fifty: 2200, century: 3400, maximum: 5200, frame: 2400 } as const;
const CONFETTI = { fifty: 0, century: 34, maximum: 60, frame: 26 } as const;
const COLOURS = ['#E9BC55', '#FFF3C4', '#C8102E', '#1F8A4C', '#FFFFFF'];

/** Full-screen gold celebration. It never takes touches, so scoring can carry on. */
export function Celebration({ info, onDone }: { info: CelebrationInfo | null; onDone: () => void }) {
  const animation = useApp((s) => s.settings.animation);
  if (!info || animation === 'off') return null;
  return (
    <Portal>
      <Show key={info.key} info={info} onDone={onDone} full={animation === 'full'} />
    </Portal>
  );
}

function Show({ info, onDone, full }: { info: CelebrationInfo; onDone: () => void; full: boolean }) {
  const graphics = useApp((s) => s.settings.graphics);
  const [value] = useState(() => new Animated.Value(0));
  const [spin] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const length = LENGTH[info.kind];
    Animated.sequence([
      Animated.timing(value, { toValue: 1, duration: 320, easing: Easing.out(Easing.back(1.6)), useNativeDriver: NATIVE_DRIVER }),
      Animated.delay(length - 720),
      Animated.timing(value, { toValue: 2, duration: 400, useNativeDriver: NATIVE_DRIVER }),
    ]).start();
    Animated.timing(spin, { toValue: 1, duration: length, easing: Easing.linear, useNativeDriver: NATIVE_DRIVER }).start();
    const timer = setTimeout(onDone, length);
    return () => clearTimeout(timer);
  }, [info, onDone, spin, value]);

  const count = full ? Math.round(CONFETTI[info.kind] * (graphics === 'high' ? 1 : graphics === 'medium' ? 0.5 : 0)) : 0;
  const big = info.kind === 'maximum' || info.kind === 'century';

  return (
    <View style={styles.root} accessibilityLiveRegion="polite">
      {big && full ? (
        <Animated.View
          style={[
            styles.rays,
            {
              opacity: value.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 0.9, 0] }),
              transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '50deg'] }) }, { scale: 1.2 }],
            },
          ]}>
          {Array.from({ length: 10 }, (_, i) => (
            <View
              key={i}
              style={[
                styles.ray,
                gradient('linear-gradient(0deg, transparent 0%, rgba(233,188,85,0.34) 50%, transparent 100%)'),
                { transform: [{ rotate: `${i * 18}deg` }] },
              ]}
            />
          ))}
        </Animated.View>
      ) : null}
      {Array.from({ length: count }, (_, i) => (
        <Paper key={i} index={i} progress={spin} />
      ))}
      <Animated.View
        style={[
          styles.card,
          gradient('linear-gradient(135deg, #3A2A08 0%, #0B0B0B 45%, #0B0B0B 60%, #3A2A08 100%)'),
          {
            opacity: value.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 1, 0] }),
            transform: [{ scale: value.interpolate({ inputRange: [0, 1, 2], outputRange: [0.6, 1, 1.08] }) }],
          },
        ]}>
        <AppText style={[styles.title, tabular, big && styles.titleBig]}>{info.title}</AppText>
        <AppText style={styles.name} numberOfLines={1}>
          {info.name}
        </AppText>
      </Animated.View>
    </View>
  );
}

function Paper({ index, progress }: { index: number; progress: Animated.Value }) {
  const { width, height } = useWindowDimensions();
  const start = scatter(index, 11) * 0.35;
  const drift = (scatter(index, 12) - 0.5) * 160;
  return (
    <Animated.View
      style={{
        position: 'absolute',
        top: -30,
        left: scatter(index, 13) * width,
        width: 7,
        height: 12,
        borderRadius: 1.5,
        backgroundColor: COLOURS[index % COLOURS.length],
        opacity: progress.interpolate({ inputRange: [0, start + 0.02, 0.85, 1], outputRange: [0, 1, 1, 0] }),
        transform: [
          { translateY: progress.interpolate({ inputRange: [0, start, 1], outputRange: [0, 0, height * (0.8 + scatter(index, 14) * 0.4)] }) },
          { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [0, drift] }) },
          { rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${540 + scatter(index, 15) * 720}deg`] }) },
          { rotateX: progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${900 * scatter(index, 16)}deg`] }) },
        ],
      }}
    />
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', pointerEvents: 'none' },
  rays: { position: 'absolute', width: 900, height: 900, alignItems: 'center', justifyContent: 'center' },
  ray: { position: 'absolute', width: 70, height: 900 },
  card: {
    minWidth: 240,
    maxWidth: '86%',
    paddingHorizontal: 28,
    paddingVertical: 18,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#E9BC55',
    alignItems: 'center',
    backgroundColor: '#0B0B0B',
    boxShadow: '0px 12px 50px rgba(233, 188, 85, 0.4)',
  },
  title: { color: '#F6D98A', fontSize: 30, fontWeight: '900', letterSpacing: 1.5, textAlign: 'center' },
  titleBig: { fontSize: 44, lineHeight: 50 },
  name: { color: '#FFFFFF', fontSize: 17, fontWeight: '700', marginTop: 2 },
});
