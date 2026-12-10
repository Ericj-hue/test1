import { useLocalSearchParams } from 'expo-router';
import { useEvent } from 'expo';
import { useState } from 'react';
import { View } from 'react-native';
import type { VideoPlayer } from 'expo-video';

import { Controls, seekTo, usePlayable, usePlayer, VideoBox } from '@/components/VideoBox';
import { Btn, Chips, Empty, go, Grid, Head, Loading, Screen, T } from '@/components/ui';
import { niceDate, type Video } from '@/engine';
import { barStats } from '@/engine/track';
import { useDb } from '@/store';
import { c, useLayout } from '@/theme';

export default function Compare() {
  const q = useLocalSearchParams<{ a?: string }>();
  const db = useDb();
  const list = Object.values(db.videos).sort((x, y) => y.date - x.date);
  const [a, setA] = useState(q.a ?? list[0]?.id ?? '');
  const A = db.videos[a];
  const same = list.filter((v) => v.id !== a && v.lift === A?.lift);
  const [b, setB] = useState(same[0]?.id ?? list.find((v) => v.id !== a)?.id ?? '');
  const B = db.videos[b];
  const ua = usePlayable(A?.uri);
  const ub = usePlayable(B?.uri);
  if (list.length < 2) return <Screen title="Compare" narrow><Empty icon="compare" title="Needs two videos" text="Add another attempt to see them side by side." action="Videos" onPress={() => go('/videos')} /></Screen>;
  const opts = list.map((v) => ({ v: v.id, label: `${v.title}, ${niceDate(v.date)}` }));
  return (
    <Screen title="Compare" tint={c.orange}>
      <View style={{ gap: 8 }}><T k="strong">Left</T><Chips wrap={false} options={opts} value={a} onChange={setA} /><T k="strong">Right</T><Chips wrap={false} options={opts} value={b} onChange={setB} /></View>
      {ua === undefined || ub === undefined ? <Loading /> : !ua || !ub ? <Empty icon="video" title="Not on this device" text="One of these videos is stored on another device." /> : <Pair key={ua + ub} a={A!} b={B!} ua={ua} ub={ub} />}
    </Screen>
  );
}
function Pair({ a, b, ua, ub }: { a: Video; b: Video; ua: string; ub: string }) {
  const p = usePlayer(ua);
  const q = usePlayer(ub);
  const { height, width } = useLayout();
  const { isPlaying } = useEvent(p, 'playingChange', { isPlaying: p.playing });
  const both = (f: (x: VideoPlayer) => void) => { f(p); f(q); };
  const h = Math.min(520, height * (width < 700 ? 0.36 : 0.55));
  const sa = a.path ? barStats(a.path.points, a.path.plateFrac) : null;
  const sb = b.path ? barStats(b.path.points, b.path.plateFrac) : null;
  const avg = (s: typeof sa) => (s?.reps.length ? `${(s.reps.reduce((x, r) => x + r.speed, 0) / s.reps.length).toFixed(2)} m/s` : '–');
  return (
    <View style={{ gap: 16 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {([[a, p], [b, q]] as const).map(([v, pl], i) => <View key={i} style={{ flex: 1, gap: 8, minWidth: 0 }}><VideoBox player={pl} path={v.path?.points} style={{ height: h }} /><T k="small" numberOfLines={1}>{v.title}</T></View>)}
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Btn title={isPlaying ? 'Pause both' : 'Play both'} icon={isPlaying ? 'pause' : 'play'} onPress={() => both((x) => (isPlaying ? x.pause() : x.play()))} style={{ flex: 1 }} />
        <Btn title="Restart" kind="ghost" onPress={() => both((x) => { x.pause(); seekTo(x, 0); })} />
      </View>
      <T k="label">Line up each start point with its own controls, then play both.</T>
      <View style={{ flexDirection: width < 700 ? 'column' : 'row', gap: 16 }}><View style={{ flex: 1 }}><T k="strong">Left</T><Controls player={p} /></View><View style={{ flex: 1 }}><T k="strong">Right</T><Controls player={q} /></View></View>
      {sa || sb ? <View><Head sub="Estimates, left and right">Bar path</Head><Grid cells={[{ label: 'Range', value: `${sa ? Math.round(sa.romCm) : '–'} / ${sb ? Math.round(sb.romCm) : '–'} cm` }, { label: 'Sideways drift', value: `${sa ? Math.round(sa.driftCm) : '–'} / ${sb ? Math.round(sb.driftCm) : '–'} cm` }, { label: 'Average speed', value: `${avg(sa)}`, sub: `right ${avg(sb)}` }]} /></View> : null}
    </View>
  );
}
