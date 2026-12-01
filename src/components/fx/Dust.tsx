import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { NATIVE_DRIVER } from '@/hooks/useCloseRequest';

/** Specks of dust drifting through the lamp light. */
export function Dust({ count }: { count: number }) {
  return (
    <View style={styles.layer}>
      {Array.from({ length: count }, (_, i) => (
        <Speck key={i} index={i} />
      ))}
    </View>
  );
}

/** A repeatable value between 0 and 1. */
export function scatter(index: number, salt: number): number {
  const s = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function Speck({ index }: { index: number }) {
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(value, {
        toValue: 1,
        duration: 9000 + scatter(index, 1) * 9000,
        delay: scatter(index, 2) * 4000,
        easing: Easing.linear,
        useNativeDriver: NATIVE_DRIVER,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [index, value]);
  const size = 2 + scatter(index, 3) * 3;
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: `${scatter(index, 4) * 100}%`,
        top: `${25 + scatter(index, 5) * 65}%`,
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: '#FFE2A0',
        opacity: value.interpolate({ inputRange: [0, 0.2, 0.8, 1], outputRange: [0, 0.5, 0.35, 0] }),
        transform: [
          { translateY: value.interpolate({ inputRange: [0, 1], outputRange: [0, -120] }) },
          { translateX: value.interpolate({ inputRange: [0, 1], outputRange: [0, (scatter(index, 6) - 0.5) * 70] }) },
        ],
      }}
    />
  );
}

const styles = StyleSheet.create({ layer: { ...StyleSheet.absoluteFill, pointerEvents: 'none' } });
