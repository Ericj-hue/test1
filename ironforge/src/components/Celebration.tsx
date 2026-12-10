import { Image } from 'expo-image';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Animated, Easing, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { art, badges, liftArt, liftArtTall } from '@/art';
import { ACHIEVEMENTS, fmt, LIFT_NAME, makeId, type Lift, type RecordEvent } from '@/engine';
import { haptic, sound } from '@/services/feedback';
import { outcomeText, shareImage } from '@/services/share';
import { derive, get, usePrefs, useProfile, useUnit } from '@/store';
import { celebrate, nextCelebration, useFlow, type Celebration } from '@/store/actions';
import { alpha, c, font, gradient, LIFT_COLOR, LIFT_TEXT, useLayout } from '@/theme';
import { Wordmark } from './Nav';
import { Art, Btn, Chips, Sheet, T, toast } from './ui';

const tone = (x: Celebration) => (x.record?.lift ? LIFT_COLOR[x.record.lift] : c.orange);
const bright = (x: Celebration) => (x.record?.lift ? LIFT_TEXT[x.record.lift] : '#FFB057');

/** Replays a past record without awarding anything again. */
export function replay(e: RecordEvent) {
  const d = derive(get().db);
  celebrate({ id: makeId(), record: e, also: d.records.events.filter((o) => o !== e && o.setId === e.setId && o.setId), total: d.records.total, xp: 0 });
}

export function recordTitle(e: RecordEvent): string {
  if (e.kind === 'total') return 'New total record';
  const name = e.lift ? LIFT_NAME[e.lift] : (derive(get().db).ex[e.exerciseId ?? '']?.name ?? 'Lift');
  return e.kind === 'rep' ? `${name} ${e.reps}-rep record` : e.source === 'meet' ? `${name} competition record` : `${name} record`;
}

function Particles({ color }: { color: string }) {
  const { width, height } = useLayout();
  const [bits] = useState(() => Array.from({ length: 26 }, () => ({ v: new Animated.Value(0), x: Math.random(), d: Math.random() * 1400, t: 2600 + Math.random() * 2600, s: 2 + Math.random() * 4, drift: (Math.random() - 0.5) * 120 })));
  useEffect(() => {
    const a = bits.map((b) => Animated.loop(Animated.sequence([Animated.delay(b.d), Animated.timing(b.v, { toValue: 1, duration: b.t, easing: Easing.out(Easing.quad), useNativeDriver: true })])));
    a.forEach((x) => x.start());
    return () => a.forEach((x) => x.stop());
  }, [bits]);
  return (
    <View style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }]}>
      {bits.map((b, i) => (
        <Animated.View key={i} style={{ position: 'absolute', left: b.x * width, bottom: -10, width: b.s, height: b.s, borderRadius: b.s, backgroundColor: i % 3 ? color : '#FFE3C2', opacity: b.v.interpolate({ inputRange: [0, 0.15, 0.75, 1], outputRange: [0, 0.9, 0.5, 0] }), transform: [{ translateY: b.v.interpolate({ inputRange: [0, 1], outputRange: [0, -height * 0.95] }) }, { translateX: b.v.interpolate({ inputRange: [0, 1], outputRange: [0, b.drift] }) }] }} />
      ))}
    </View>
  );
}

function Number({ from, to, run, size, color }: { from: number; to: number; run: boolean; size: number; color: string }) {
  const u = useUnit();
  const [v, setV] = useState(run ? from : to);
  useEffect(() => {
    if (!run) return;
    const t0 = Date.now() + 650;
    let id = 0;
    const tick = () => {
      const p = Math.max(0, Math.min(1, (Date.now() - t0) / 900));
      setV(from + (to - from) * (1 - (1 - p) ** 4));
      if (p < 1) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [from, to, run]);
  return (
    <T style={{ fontFamily: font.black, fontSize: size, lineHeight: size * 0.95, color: '#fff', textShadowColor: alpha(color, 0.8), textShadowRadius: 26, fontVariant: ['tabular-nums'] }} accessibilityLabel={fmt(to, u)} adjustsFontSizeToFit numberOfLines={1}>
      {fmt(Math.abs(v - to) < 0.05 ? to : Math.round(v * 2) / 2, u, false)}
      <T style={{ fontFamily: font.head, fontSize: size * 0.3, color: c.silver }}> {u}</T>
    </T>
  );
}

function Show({ x }: { x: Celebration }) {
  const { width, height, wide } = useLayout();
  const ins = useSafeAreaInsets();
  const u = useUnit();
  const full = usePrefs().celebrate === 'full';
  const [a] = useState(() => new Animated.Value(full ? 0 : 1));
  const [card, setCard] = useState(false);
  const col = tone(x);
  useEffect(() => {
    sound(x.record ? 'record' : 'level');
    haptic('success');
    if (!full) return;
    const s = Animated.timing(a, { toValue: 1, duration: 1500, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    s.start();
    return () => s.stop();
  }, [a, full, x]);
  const step = (t0: number, dy = 26) => ({ opacity: a.interpolate({ inputRange: [t0, Math.min(1, t0 + 0.25)], outputRange: [0, 1], extrapolate: 'clamp' as const }), transform: [{ translateY: a.interpolate({ inputRange: [t0, Math.min(1, t0 + 0.3)], outputRange: [dy, 0], extrapolate: 'clamp' as const }) }] });
  const r = x.record;
  const bg = r?.lift ? (wide ? liftArt : liftArtTall)[r.lift] : x.meet ? art.competition : x.achievement || x.rank ? (wide ? art.hall : art.hallTall) : art.hero;
  const badge = x.rank ? badges[x.rank.badge] : x.achievement ? badges[x.achievement.badge] : null;
  const size = Math.min(width * 0.36, 190, height * 0.23);
  const totalEv = x.also.find((e) => e.kind === 'total');
  return (
    <View style={{ flex: 1, backgroundColor: '#000' }} accessibilityViewIsModal>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: a.interpolate({ inputRange: [0, 0.3], outputRange: [0, 1], extrapolate: 'clamp' }), transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [1.14, 1] }) }] }]}>
        <Image source={bg} style={StyleSheet.absoluteFill} contentFit="cover" />
      </Animated.View>
      <View style={[StyleSheet.absoluteFill, gradient(`linear-gradient(180deg, rgba(0,0,0,0.72) 0%, rgba(0,0,0,0.35) 35%, rgba(0,0,0,0.92) 82%)`)]} />
      <View style={[StyleSheet.absoluteFill, gradient(`radial-gradient(ellipse 70% 45% at 50% 100%, ${alpha(col, 0.4)} 0%, transparent 100%)`)]} />
      {full ? <Particles color={bright(x)} /> : null}
      <Pressable onPress={nextCelebration} accessibilityRole="button" accessibilityLabel="Skip" style={{ position: 'absolute', zIndex: 5, top: ins.top + 14, right: 16, minWidth: 64, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <T style={{ fontFamily: font.head, fontSize: 18, color: c.silver }}>Skip</T>
      </Pressable>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'flex-end', alignItems: 'center', padding: 24, paddingTop: ins.top + 70, paddingBottom: ins.bottom + 26 }}>
        <View style={{ width: '100%', maxWidth: 560, gap: 16 }}>
          {badge ? (
            <Animated.View style={[{ alignSelf: 'center' }, step(0.15, 0), { transform: [{ perspective: 800 }, { rotateY: a.interpolate({ inputRange: [0.15, 1], outputRange: ['540deg', '0deg'], extrapolate: 'clamp' }) }] }]}>
              <Image source={badge} style={{ width: Math.min(250, width * 0.6), height: Math.min(250, width * 0.6) }} contentFit="contain" />
            </Animated.View>
          ) : null}
          <Animated.View style={step(0.1)}>
            <T k="h2" color={bright(x)} center={!r}>{r ? recordTitle(r) : x.rank ? `Rank ${x.rank.level}` : x.meet ? 'Competition complete' : 'Achievement unlocked'}</T>
          </Animated.View>
          {r ? (
            <>
              <Animated.View style={step(0.2, 60)}><Number from={r.previous} to={r.kg} run={full} size={size} color={col} /></Animated.View>
              {r.reps > 1 ? <Animated.View style={step(0.4)}><T k="h1">{r.reps} reps</T></Animated.View> : null}
              <Animated.View style={[{ flexDirection: 'row', flexWrap: 'wrap', gap: 1, backgroundColor: c.lineStrong, borderWidth: 1, borderColor: c.lineStrong, borderRadius: 4, overflow: 'hidden' }, step(0.55)]}>
                {[['Before', fmt(r.previous, u)], ['Improvement', `+${fmt(r.kg - r.previous, u)}`], ...(x.total ? [['SBD total', fmt(totalEv?.kg ?? x.total, u)]] : []), ...(x.xp ? [['XP', `+${x.xp}`]] : [])].map(([l, v]) => (
                  <View key={l} style={{ flexGrow: 1, flexBasis: 110, backgroundColor: 'rgba(10,11,13,0.86)', padding: 12 }}>
                    <T k="label">{l}</T>
                    <T k="num" size={24}>{v}</T>
                  </View>
                ))}
              </Animated.View>
              {totalEv ? <Animated.View style={step(0.65)}><T k="strong" color={bright(x)}>New total record: {fmt(totalEv.kg, u)}, up {fmt(totalEv.kg - totalEv.previous, u)}</T></Animated.View> : null}
            </>
          ) : (
            <Animated.View style={[{ gap: 6 }, step(0.35)]}>
              <T k="hero" center size={Math.min(64, width * 0.14)}>{x.rank?.name ?? x.achievement?.title ?? x.meet?.name}</T>
              <T k="body" center color={c.silver}>{x.rank?.text ?? x.achievement?.text ?? (x.meet ? `Total ${fmt(x.meet.total, u)}` : '')}</T>
              {x.xp ? <T k="num" center color={c.orange}>+{x.xp} XP</T> : null}
              {x.achievement?.unlocks ? <T k="small" center>New avatar item unlocked</T> : null}
            </Animated.View>
          )}
          <Animated.View style={[{ flexDirection: 'row', gap: 10, marginTop: 8 }, step(0.7)]}>
            <Btn title="Share card" icon="share" kind="ghost" onPress={() => setCard(true)} style={{ flex: 1 }} />
            <Btn title="Continue" color={r ? col : c.orange} onPress={nextCelebration} style={{ flex: 1 }} />
          </Animated.View>
        </View>
      </ScrollView>
      <ShareSheet open={card} onClose={() => setCard(false)} x={x} />
    </View>
  );
}

export function ShareSheet({ open, onClose, x }: { open: boolean; onClose: () => void; x: Celebration }) {
  const [shape, setShape] = useState<'card' | 'story'>('card');
  const [busy, setBusy] = useState(false);
  const ref = useRef<ComponentRef<typeof View>>(null);
  const run = async (save: boolean) => {
    setBusy(true);
    const o = await shareImage(ref, `ironforge-${shape}`, save);
    setBusy(false);
    const t = outcomeText(o);
    if (t) toast(t, o === 'failed' ? 'bad' : 'good');
  };
  return (
    <Sheet open={open} onClose={onClose} title="Share" footer={<View style={{ flexDirection: 'row', gap: 10 }}>{Platform.OS === 'web' ? <Btn title="Download" icon="download" kind="ghost" busy={busy} onPress={() => void run(true)} style={{ flex: 1 }} /> : null}<Btn title="Share image" icon="share" busy={busy} onPress={() => void run(false)} style={{ flex: 1 }} /></View>}>
      <Chips options={[{ v: 'card', label: 'Card' }, { v: 'story', label: 'Story (9:16)' }]} value={shape} onChange={setShape} />
      <View style={{ alignItems: 'center' }}><ShareCard x={x} shape={shape} innerRef={ref} /></View>
    </Sheet>
  );
}

function ShareCard({ x, shape, innerRef }: { x: Celebration; shape: 'card' | 'story'; innerRef: React.RefObject<ComponentRef<typeof View> | null> }) {
  const u = useUnit();
  const me = useProfile();
  const w = 300;
  const h = shape === 'card' ? 375 : 533;
  const r = x.record;
  const bg = r?.lift ? liftArtTall[r.lift as Lift] : x.meet ? art.competition : art.hallTall;
  const badge = x.rank ? badges[x.rank.badge] : x.achievement ? badges[x.achievement.badge] : null;
  return (
    <View ref={innerRef} collapsable={false} style={{ width: w, height: h, backgroundColor: '#000', overflow: 'hidden' }}>
      <Art source={bg} style={{ width: w, height: h, justifyContent: 'space-between' }} tint="#000000">
        <View style={{ padding: 18, flexDirection: 'row', justifyContent: 'space-between' }}><Wordmark size={18} /></View>
        <View style={{ padding: 18, gap: 4 }}>
          {badge ? <Image source={badge} style={{ width: 130, height: 130, alignSelf: 'center' }} contentFit="contain" /> : null}
          <T k="h3" color={bright(x)}>{r ? recordTitle(r) : x.rank ? `Rank ${x.rank.level}` : x.meet ? 'Competition total' : 'Achievement'}</T>
          <T style={{ fontFamily: font.black, fontSize: r || x.meet ? 70 : 38, lineHeight: r || x.meet ? 68 : 40, textTransform: 'uppercase' }} numberOfLines={2} adjustsFontSizeToFit>{r ? `${fmt(r.kg, u, false)} ${u}` : x.meet ? fmt(x.meet.total, u) : (x.rank?.name ?? x.achievement?.title)}</T>
          {r ? <T k="strong">{r.reps > 1 ? `${r.reps} reps, ` : ''}+{fmt(r.kg - r.previous, u)}</T> : null}
          <View style={{ height: 2, width: 44, backgroundColor: tone(x), marginVertical: 8 }} />
          <T k="small" color={c.silver}>{me.name}{x.total && r ? `  |  Total ${fmt(x.total, u)}` : ''}</T>
        </View>
      </Art>
    </View>
  );
}

export function CelebrationHost() {
  const x = useFlow((s) => s.queue[0]);
  const mode = usePrefs().celebrate;
  useEffect(() => {
    if (!x || mode !== 'off') return;
    toast(x.record ? `${recordTitle(x.record)}` : x.rank ? `Rank reached: ${x.rank.name}` : `Unlocked: ${x.achievement?.title ?? x.meet?.name ?? ''}`);
    nextCelebration();
  }, [x, mode]);
  if (!x || mode === 'off') return null;
  return (
    <Modal visible transparent={false} animationType="fade" onRequestClose={nextCelebration} statusBarTranslucent>
      <Show key={x.id} x={x} />
    </Modal>
  );
}
export const achievementFor = (id: string) => ACHIEVEMENTS.find((a) => a.id === id);
