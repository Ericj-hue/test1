import { Image } from 'expo-image';
import { lazy, Suspense } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { art } from '@/art';
import { Loading } from '@/components/ui';
import { colorOf } from '@/engine/avatar';
import type { AvatarConfig } from '@/engine';
import { usePrefs } from '@/store';
import { c } from '@/theme';

const Scene = lazy(() => import('./AvatarScene'));
const LITE: Record<string, number> = {
  athlete: require('../../../assets/art/avatar-athlete.webp'),
  titan: require('../../../assets/art/avatar-titan.webp'),
  heavy: require('../../../assets/art/avatar-heavy.webp'),
  valkyrie: require('../../../assets/art/avatar-valkyrie.webp'),
  forge: require('../../../assets/art/avatar-forge.webp'),
};
export const SCENES: Record<string, { art: number; rim: string }> = {
  forge: { art: art.hero, rim: '#F97316' }, squat: { art: art.squat, rim: '#FF3B3B' }, bench: { art: art.bench, rim: '#3A86F5' }, deadlift: { art: art.deadlift, rim: '#FF9A2E' }, recovery: { art: art.recovery, rim: '#9DB4CC' }, arena: { art: art.competition, rim: '#F97316' }, hall: { art: art.hall, rim: '#F5B13D' },
};

/** The athlete. Uses a still picture when lighter graphics are chosen. */
export function Avatar({ look, spin, style }: { look: AvatarConfig; spin?: boolean; style?: StyleProp<ViewStyle> }) {
  const low = usePrefs().graphics === 'low';
  const rim = SCENES[look.scene]?.rim ?? c.orange;
  if (low) return <View style={[{ overflow: 'hidden' }, style]}><Image source={LITE[look.body] ?? LITE.athlete} style={{ flex: 1 }} contentFit="contain" alt="Your athlete" /></View>;
  return (
    <View style={[{ overflow: 'hidden' }, style]}>
      <Suspense fallback={<Loading text="Loading your athlete" />}>
        <Scene look={look} spin={spin} colors={{ skin: colorOf('skin', look.skin), outfit: colorOf('outfitColor', look.outfitColor), belt: colorOf('belt', look.belt), wraps: colorOf('wraps', look.wraps), knees: colorOf('knees', look.knees), hair: colorOf('hairColor', look.hairColor), rim }} dom={{ style: { flex: 1, backgroundColor: 'transparent' }, scrollEnabled: false }} />
      </Suspense>
    </View>
  );
}
