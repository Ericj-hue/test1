import { useEffect, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, View, type ImageSourcePropType } from 'react-native';

import { NATIVE_DRIVER } from '@/hooks/useCloseRequest';
import { useApp, type BackgroundName } from '@/store';
import { gradient, useTheme } from '@/theme';

import { Dust } from './Dust';

export const BACKGROUNDS: Record<Exclude<BackgroundName, 'classic' | 'custom'>, ImageSourcePropType> = {
  club: require('../../../assets/render/club.jpg'),
  macro: require('../../../assets/render/macro.jpg'),
  arena: require('../../../assets/render/arena.jpg'),
  noir: require('../../../assets/render/noir.jpg'),
};

interface BackdropProps {
  /** The home screen: brighter, with a slow camera move and drifting dust. */
  hero?: boolean;
}

/** Full-screen background: a rendered scene, the player's wallpaper, or lit baize. */
export function Backdrop({ hero = false }: BackdropProps) {
  const theme = useTheme();
  const background = useApp((s) => s.settings.background);
  const wallpaper = useApp((s) => s.settings.wallpaper);
  const blur = useApp((s) => s.settings.blur);
  const brightness = useApp((s) => s.settings.brightness);
  const animation = useApp((s) => s.settings.animation);
  const graphics = useApp((s) => s.settings.graphics);
  const [failed, setFailed] = useState<string | null>(null);

  let source: ImageSourcePropType | null = null;
  if (background === 'custom') source = wallpaper && wallpaper !== failed ? { uri: wallpaper } : BACKGROUNDS.club;
  else if (background !== 'classic') source = BACKGROUNDS[background];

  // Text must stay readable, so screens full of content are always darker than the home screen.
  const light = brightness / 100;
  const veil = theme.dark ? (hero ? 0.62 - 0.6 * light : 0.94 - 0.3 * light) : hero ? 0.8 : 0.9;

  return (
    <View style={[styles.fill, { backgroundColor: theme.bg }]}>
      {source ? (
        <>
          <CameraMove active={hero && animation === 'full' && graphics !== 'low'}>
            <Image
              source={source}
              resizeMode="cover"
              blurRadius={blur + (hero ? 0 : 2)}
              onError={() => setFailed(wallpaper)}
              accessible={false}
              style={styles.image}
            />
          </CameraMove>
          <View style={[styles.fill, { backgroundColor: theme.bg, opacity: veil }]} />
        </>
      ) : null}
      <View
        style={[
          styles.fill,
          source
            ? gradient(`linear-gradient(180deg, ${theme.shade} 0%, ${theme.shade} ${hero ? 22 : 4}%, transparent ${hero ? 46 : 24}%, transparent 60%, ${theme.shade} 100%)`)
            : gradient(`radial-gradient(circle at 50% 22%, ${theme.backdrop[0]} 0%, ${theme.backdrop[1]} 46%, ${theme.backdrop[2]} 100%)`),
        ]}
      />
      {hero && theme.dark && animation === 'full' ? <Dust count={graphics === 'high' ? 16 : graphics === 'medium' ? 8 : 0} /> : null}
    </View>
  );
}

/** A slow drift and zoom, like a camera on a crane. */
function CameraMove({ active, children }: { active: boolean; children: React.ReactNode }) {
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!active) {
      value.setValue(0);
      return undefined;
    }
    const step = (toValue: number) =>
      Animated.timing(value, { toValue, duration: 16000, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE_DRIVER });
    const loop = Animated.loop(Animated.sequence([step(1), step(0)]));
    loop.start();
    return () => loop.stop();
  }, [active, value]);
  return (
    <Animated.View
      style={[
        styles.fill,
        {
          transform: [
            { scale: value.interpolate({ inputRange: [0, 1], outputRange: [1.02, 1.12] }) },
            { translateY: value.interpolate({ inputRange: [0, 1], outputRange: [0, -14] }) },
          ],
        },
      ]}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFill, overflow: 'hidden', pointerEvents: 'none' },
  image: { width: '100%', height: '100%' },
});
