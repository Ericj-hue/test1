import { usePathname } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { activeWorkout } from '@/store/actions';
import { useDb, useProfile } from '@/store';
import { alpha, c, font, gradient, RAIL } from '@/theme';
import { Icon, type IconName } from './Icon';
import { go, T } from './ui';

export const TABS: { path: string; label: string; icon: IconName; also: string[] }[] = [
  { path: '/', label: 'Home', icon: 'home', also: ['/coach', '/missions', '/reports', '/notices', '/gym', '/lift'] },
  { path: '/train', label: 'Train', icon: 'train', also: ['/workout', '/program', '/programs', '/exercises', '/exercise', '/history', '/calendar', '/plates', '/cycles', '/videos', '/video', '/compare'] },
  { path: '/stats', label: 'Stats', icon: 'stats', also: ['/bodyweight', '/recovery', '/nutrition', '/dna', '/e1rm', '/timemachine'] },
  { path: '/records', label: 'Records', icon: 'records', also: ['/competitions', '/competition', '/achievements', '/hall', '/community'] },
  { path: '/profile', label: 'Profile', icon: 'profile', also: ['/settings', '/avatar', '/goals', '/account', '/equipment', '/privacy', '/notifications', '/athlete'] },
];
export function useTab(): number {
  const p = usePathname();
  const i = TABS.findIndex((t) => p === t.path || t.also.some((a) => p === a || p.startsWith(`${a}/`)));
  return i < 0 ? 0 : i;
}

export function Wordmark({ size = 24 }: { size?: number }) {
  return (
    <T style={{ fontFamily: font.black, fontSize: size, lineHeight: size * 1.1, letterSpacing: size * 0.02 }} accessibilityLabel="IRONFORGE">
      IRON<T style={{ fontFamily: font.black, fontSize: size, color: c.orange }}>FORGE</T>
    </T>
  );
}

export function Rail() {
  const on = useTab();
  const path = usePathname();
  const db = useDb();
  const me = useProfile();
  const active = activeWorkout(db);
  return (
    <View role="navigation" style={{ width: RAIL, backgroundColor: c.bg2, borderRightWidth: 1, borderColor: c.line, paddingVertical: 22, gap: 4 }}>
      <View style={{ paddingHorizontal: 20, paddingBottom: 20 }}><Wordmark size={27} /></View>
      {TABS.map((t, i) => <RailItem key={t.path} label={t.label} icon={t.icon} on={i === on && path !== '/coach'} onPress={() => go(t.path)} />)}
      <View style={{ height: 1, backgroundColor: c.line, marginVertical: 12, marginHorizontal: 20 }} />
      <RailItem label="Coach" icon="coach" on={path === '/coach'} onPress={() => go('/coach')} />
      <RailItem label="Virtual gym" icon="cube" on={path === '/gym'} onPress={() => go('/gym')} />
      <View style={{ flex: 1 }} />
      {active ? <RailItem label="Resume session" icon="bolt" on={path.startsWith('/workout')} onPress={() => go(`/workout/${active.id}`)} /> : null}
      <T k="label" style={{ paddingHorizontal: 20, paddingTop: 8 }} numberOfLines={1}>{me.name || 'Athlete'}</T>
    </View>
  );
}
function RailItem({ label, icon, on, onPress }: { label: string; icon: IconName; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityState={{ selected: on }} accessibilityLabel={label} style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [{ flexDirection: 'row', alignItems: 'center', gap: 13, height: 48, paddingHorizontal: 20 }, on ? gradient(`linear-gradient(90deg, ${alpha(c.orange, 0.2)} 0%, transparent 100%)`) : hovered ? { backgroundColor: c.line } : null]}>
      <View style={{ position: 'absolute', left: 0, top: 10, bottom: 10, width: 3, backgroundColor: on ? c.orange : 'transparent' }} />
      <Icon name={icon} size={21} color={on ? c.orange : c.dim} />
      <T style={{ fontFamily: font.head, fontSize: 18.5, color: on ? c.text : c.dim }}>{label}</T>
    </Pressable>
  );
}

export function BottomBar() {
  const ins = useSafeAreaInsets();
  const on = useTab();
  const active = activeWorkout(useDb());
  return (
    <View role="navigation">
      {active ? (
        <Pressable onPress={() => go(`/workout/${active.id}`)} accessibilityRole="button" accessibilityLabel={`Resume ${active.name}`} style={[{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, minHeight: 48 }, gradient('linear-gradient(90deg, #E2570B 0%, #F97316 100%)'), { backgroundColor: c.orange }]}>
          <Icon name="bolt" size={18} color={c.onOrange} width={2.2} />
          <T style={{ fontFamily: font.head, fontSize: 17, color: c.onOrange, flex: 1 }} numberOfLines={1}>{active.name}</T>
          <T style={{ fontFamily: font.head, fontSize: 17, color: c.onOrange }}>Resume</T>
        </Pressable>
      ) : null}
      <View style={{ flexDirection: 'row', backgroundColor: c.bg2, borderTopWidth: 1, borderColor: c.line, paddingBottom: ins.bottom }}>
        {TABS.map((t, i) => (
          <Pressable key={t.path} onPress={() => go(t.path)} accessibilityRole="tab" accessibilityState={{ selected: i === on }} accessibilityLabel={t.label} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', height: 62, gap: 3 }}>
            <View style={{ position: 'absolute', top: -1, width: 34, height: 2, backgroundColor: i === on ? c.orange : 'transparent' }} />
            <Icon name={t.icon} size={23} color={i === on ? c.orange : c.mute} />
            <T style={{ fontFamily: font.semi, fontSize: 13.5, lineHeight: 16, color: i === on ? c.text : c.mute }}>{t.label}</T>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
