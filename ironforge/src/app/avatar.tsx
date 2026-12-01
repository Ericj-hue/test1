import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { badges } from '@/art';
import { Avatar, SCENES } from '@/components/avatar/Avatar';
import { Icon } from '@/components/Icon';
import { Chips, go, Head, Screen, T, toast } from '@/components/ui';
import { ACHIEVEMENT_BY_ID, type AvatarConfig } from '@/engine';
import { isUnlocked, UNLOCKED_BY, WARDROBE } from '@/engine/avatar';
import { haptic } from '@/services/feedback';
import { setProfile, useDb, useProfile } from '@/store';
import { alpha, c, gradient, useLayout } from '@/theme';

export default function AvatarScreen() {
  const me = useProfile();
  const db = useDb();
  const { wide, height } = useLayout();
  const [slot, setSlot] = useState<keyof AvatarConfig>('outfit');
  const [look, setLook] = useState(me.avatar);
  const group = WARDROBE.find((w) => w.slot === slot)!;
  const choose = (id: string) => {
    if (!isUnlocked(slot, id, db.unlocked)) {
      const by = UNLOCKED_BY[`${slot}:${id}`][0];
      return toast(`Locked. ${by.title}: ${by.text}`, 'info');
    }
    const next = { ...look, [slot]: id };
    haptic('light');
    setLook(next);
    setProfile({ avatar: next });
  };
  const trophies = Object.values(db.unlocked).sort((a, b) => b.date - a.date).slice(0, 6).map((x) => ACHIEVEMENT_BY_ID[x.id]).filter(Boolean);
  const stage = (
    <View style={{ height: wide ? Math.max(520, height - 220) : Math.min(460, height * 0.52), borderRadius: 4, overflow: 'hidden', borderWidth: 1, borderColor: c.line, backgroundColor: '#0B0C0F' }}>
      <Image source={SCENES[look.scene]?.art} style={[StyleSheet.absoluteFill, { opacity: 0.4 }]} contentFit="cover" blurRadius={6} alt="" />
      <View style={[StyleSheet.absoluteFill, gradient(`radial-gradient(ellipse 60% 60% at 50% 55%, transparent 0%, rgba(8,9,11,0.85) 100%)`)]} />
      <Avatar look={look} style={StyleSheet.absoluteFill} />
    </View>
  );
  const panel = (
    <View style={{ gap: 14, flex: wide ? 1 : undefined }}>
      <Chips wrap={false} options={WARDROBE.map((w) => ({ v: w.slot, label: w.label }))} value={slot} onChange={setSlot} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {group.options.map((x) => {
          const on = look[slot] === x.id;
          const open = isUnlocked(slot, x.id, db.unlocked);
          const by = UNLOCKED_BY[`${slot}:${x.id}`]?.[0];
          return (
            <Pressable key={x.id} onPress={() => choose(x.id)} accessibilityRole="radio" accessibilityState={{ checked: on, disabled: !open }} accessibilityLabel={`${x.label}${open ? '' : `, locked: ${by?.title}`}`} style={({ pressed }) => ({ flexGrow: 1, flexBasis: 140, minHeight: 74, padding: 12, gap: 4, borderRadius: 4, borderWidth: 1, borderColor: on ? c.orange : c.lineStrong, backgroundColor: on ? alpha(c.orange, 0.16) : pressed ? c.raised : c.card, opacity: open ? 1 : 0.62 })}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {x.color ? <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: x.color, borderWidth: 1, borderColor: c.lineStrong }} /> : null}
                <T k="strong" style={{ flex: 1 }}>{x.label}</T>
                {open ? (on ? <Icon name="check" size={18} color={c.orange} /> : null) : <Icon name="lock" size={17} color={c.mute} />}
              </View>
              {!open ? <T k="label">{by?.title}</T> : null}
            </Pressable>
          );
        })}
      </View>
      <T k="label">Drag to rotate. Items are cosmetic, unlocked by milestones, and do not represent real muscle growth.</T>
      <View>
        <Head>On display</Head>
        {trophies.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>{trophies.map((a) => <Pressable key={a.id} onPress={() => go('/achievements')} accessibilityRole="button" accessibilityLabel={a.title} style={{ width: 92, alignItems: 'center' }}><Image source={badges[a.badge]} style={{ width: 78, height: 78 }} contentFit="contain" alt="" /><T k="label" center numberOfLines={2}>{a.title}</T></Pressable>)}</ScrollView> : <T k="small">Achievements you unlock are shown here.</T>}
      </View>
    </View>
  );
  return (
    <Screen title="Your athlete" tint={SCENES[look.scene]?.rim}>
      {wide ? <View style={{ flexDirection: 'row', gap: 24 }}><View style={{ flex: 1.1 }}>{stage}</View>{panel}</View> : <>{stage}{panel}</>}
    </Screen>
  );
}
