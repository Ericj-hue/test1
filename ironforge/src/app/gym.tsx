import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { art, liftArt } from '@/art';
import { Icon, type IconName } from '@/components/Icon';
import { Art, Cols, go, Head, Screen, T } from '@/components/ui';
import { countdown, fmt, LIFTS, r1, readiness, ymd, type Lift } from '@/engine';
import { useData, useUnit } from '@/store';
import { alpha, c, LIFT_COLOR, LIFT_TEXT } from '@/theme';

/** Where each zone sits in the rendered gym, as fractions of the picture. */
const ZONES: { id: string; name: string; href: string; color: string; icon: IconName; at: [number, number]; art: number }[] = [
  { id: 'squat', name: 'Squat zone', href: '/lift/squat', color: LIFT_COLOR.squat, icon: 'squat', at: [0.25, 0.36], art: liftArt.squat },
  { id: 'bench', name: 'Bench arena', href: '/lift/bench', color: LIFT_COLOR.bench, icon: 'bench', at: [0.47, 0.3], art: liftArt.bench },
  { id: 'deadlift', name: 'Deadlift pit', href: '/lift/deadlift', color: LIFT_COLOR.deadlift, icon: 'deadlift', at: [0.67, 0.28], art: liftArt.deadlift },
  { id: 'recovery', name: 'Recovery lab', href: '/recovery', color: '#9DB4CC', icon: 'heart', at: [0.27, 0.7], art: art.recovery },
  { id: 'meet', name: 'Competition hall', href: '/competitions', color: c.orange, icon: 'flag', at: [0.53, 0.66], art: art.competition },
  { id: 'hall', name: 'Hall of fame', href: '/hall', color: '#F5B13D', icon: 'trophy', at: [0.76, 0.54], art: art.hall },
];

export default function Gym() {
  const d = useData();
  const u = useUnit();
  const [w, setW] = useState(0);
  const m = Object.values(d.db.competitions).filter((x) => x.status === 'planned' && x.date >= ymd(d.now)).sort((a, b) => a.date.localeCompare(b.date))[0];
  const rd = readiness(Object.values(d.db.recovery).find((x) => x.date === ymd(d.now)));
  const fact = (id: string): string => {
    if ((LIFTS as string[]).includes(id)) {
      const b = d.records.best[id as Lift];
      const e = d.records.e1[id as Lift];
      return b ? `${fmt(b.kg, u)}${e ? `, estimate ${fmt(r1(e.kg), u)}` : ''}` : 'No record yet';
    }
    return id === 'recovery' ? (rd === null ? 'Check in today' : `Readiness ${rd}`) : id === 'meet' ? (m ? `${m.name}, ${countdown(m, ymd(d.now))} days` : 'Plan a meet') : `${d.records.events.length} records`;
  };
  const tight = w > 0 && w < 620;
  return (
    <Screen title="Virtual gym" sub="Step into a zone." tint={c.orange}>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ width: '100%', aspectRatio: 1.6, borderRadius: 4, overflow: 'hidden', borderWidth: 1, borderColor: c.line, backgroundColor: c.bg2 }}>
        <Image source={art.gym} style={{ width: '100%', height: '100%' }} contentFit="cover" alt="A cut-away of the gym with six lit zones" />
        {ZONES.map((z) => (
          <Pressable key={z.id} onPress={() => go(z.href)} accessibilityRole="button" accessibilityLabel={`${z.name}: ${fact(z.id)}`} style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({ position: 'absolute', left: `${(z.at[0] - 0.11) * 100}%`, top: `${(z.at[1] - 0.15) * 100}%`, width: '22%', height: '31%', alignItems: 'center', justifyContent: 'flex-end', borderRadius: 4, backgroundColor: pressed || hovered ? alpha(z.color, 0.16) : 'transparent' })}>
            <View style={{ alignItems: 'center', backgroundColor: 'rgba(8,9,11,0.78)', borderBottomWidth: 2, borderColor: z.color, paddingHorizontal: tight ? 6 : 12, paddingVertical: tight ? 3 : 6, borderRadius: 3 }}>
              <T k="strong" size={tight ? 10.5 : 15} numberOfLines={1}>{z.name}</T>
              {tight || w < 900 ? null : <T k="label" color={c.silver} numberOfLines={1}>{fact(z.id)}</T>}
            </View>
          </Pressable>
        ))}
      </View>
      <View>
        <Head>Zones</Head>
        <Cols min={280}>
          {ZONES.map((z) => (
            <Pressable key={z.id} onPress={() => go(z.href)} accessibilityRole="button" accessibilityLabel={z.name} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
              <Art source={z.art} lazy tint={c.card} position="top center" style={{ height: 190, justifyContent: 'flex-end', borderRadius: 4, borderWidth: 1, borderColor: alpha(z.color.length === 7 ? z.color : c.orange, 0.4), padding: 14 }}>
                <View style={{ position: 'absolute', left: 0, top: 0, width: 44, height: 3, backgroundColor: z.color }} />
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Icon name={z.icon} size={19} color={LIFT_TEXT[z.id as Lift] ?? z.color} /><T k="h3">{z.name}</T></View>
                <T k="small" color={c.silver}>{fact(z.id)}</T>
              </Art>
            </Pressable>
          ))}
        </Cols>
      </View>
    </Screen>
  );
}
