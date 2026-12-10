import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { art, badges } from '@/art';
import { Bar, Btn, Head, Screen, Sheet, T, toast } from '@/components/ui';
import { achievementCtx, ACHIEVEMENTS, dots, makeId, niceDate, rankFor, RANKS, totalXp, type Achievement } from '@/engine';
import { rpc, useAccount } from '@/services/account';
import { useData } from '@/store';
import { bodyweightNow, celebrate } from '@/store/actions';
import { c } from '@/theme';

const GROUPS = ['Records', 'Squat', 'Bench', 'Deadlift', 'Total', 'Training', 'Competition'] as const;

export default function Achievements() {
  const d = useData();
  const user = useAccount((s) => s.user);
  const [sel, setSel] = useState<Achievement | null>(null);
  const total = totalXp(Object.values(d.db.xp));
  const { rank } = rankFor(total);
  const bw = bodyweightNow(d.db);
  const ctx = achievementCtx(d.db, d.records, d.prefs.weeklyTarget, bw && d.profile?.sex ? dots(d.profile.sex, bw, d.records.total) : 0, d.now);
  const n = Object.keys(d.db.unlocked).length;
  const got = sel ? d.db.unlocked[sel.id] : undefined;
  return (
    <Screen title="Achievements" sub={`${n} of ${ACHIEVEMENTS.length} unlocked`} art={art.hall}>
      <View>
        <Head sub={`${total.toLocaleString('en')} XP`}>Ranks</Head>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {RANKS.map((r) => { const on = total >= r.xp; return (
            <View key={r.level} style={{ flexGrow: 1, flexBasis: 140, maxWidth: 200, alignItems: 'center', gap: 4, padding: 12, borderRadius: 4, borderWidth: 1, borderColor: r.level === rank.level ? r.color : c.line, backgroundColor: c.card }}>
              <Image source={badges[r.badge]} style={{ width: 92, height: 92, opacity: on ? 1 : 0.28 }} contentFit="contain" alt="" />
              <T k="h3" center color={on ? r.color : c.mute}>{r.name}</T>
              <T k="label" center>{r.xp.toLocaleString('en')} XP</T>
              <T k="label" center>{r.text}</T>
            </View>
          ); })}
        </View>
      </View>
      {GROUPS.map((g) => (
        <View key={g}>
          <Head>{g}</Head>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {ACHIEVEMENTS.filter((a) => a.group === g).map((a) => {
              const on = !!d.db.unlocked[a.id];
              const v = Math.min(1, a.value(ctx) / a.target);
              return (
                <Pressable key={a.id} onPress={() => setSel(a)} accessibilityRole="button" accessibilityLabel={`${a.title}, ${on ? 'unlocked' : `${Math.round(v * 100)}%`}`} style={({ pressed }) => ({ width: 138, alignItems: 'center', gap: 6, padding: 12, borderRadius: 4, borderWidth: 1, borderColor: c.line, backgroundColor: pressed ? c.raised : c.card })}>
                  <Image source={badges[a.badge]} style={{ width: 98, height: 98, opacity: on ? 1 : 0.22 }} contentFit="contain" alt="" />
                  <T k="strong" center numberOfLines={2} color={on ? undefined : c.dim}>{a.title}</T>
                  {on ? <T k="label">{niceDate(d.db.unlocked[a.id].date, true)}</T> : <View style={{ width: '100%' }}><Bar value={v} /></View>}
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
      <Sheet open={!!sel} onClose={() => setSel(null)} title={sel?.title ?? ''} footer={got && sel ? <View style={{ flexDirection: 'row', gap: 10 }}>{user ? <Btn title="Post" kind="ghost" style={{ flex: 1 }} onPress={() => { rpc('post_create', { k: 'achievement', b: { title: sel.title, text: sel.text }, aud: 'public' }).then(() => toast('Posted'), (e: Error) => toast(e.message, 'bad')); }} /> : null}<Btn title="Replay and share" icon="play" style={{ flex: 1 }} onPress={() => { const a = sel; setSel(null); setTimeout(() => celebrate({ id: makeId(), achievement: a, total: d.records.total, xp: 0, also: [] }), 350); }} /></View> : undefined}>
        {sel ? <View style={{ alignItems: 'center', gap: 12 }}><Image source={badges[sel.badge]} style={{ width: 200, height: 200, opacity: got ? 1 : 0.3 }} contentFit="contain" alt="" /><T k="body" center>{sel.text}</T>{got ? <T k="small">Unlocked {niceDate(got.date, true)}</T> : <><View style={{ width: '100%' }}><Bar value={sel.value(ctx) / sel.target} /></View><T k="small">{Math.round(sel.value(ctx) * 10) / 10} of {sel.target}</T></>}{sel.unlocks ? <T k="label">Avatar reward: {sel.unlocks.replace(':', ', ')}</T> : null}</View> : null}
      </Sheet>
    </Screen>
  );
}
