import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { BarTracker } from '@/components/BarTracker';
import { Controls, seekTo, usePlayable, usePlayer, VideoBox } from '@/components/VideoBox';
import { Btn, Chips, confirm, Empty, Field, go, Grid, Head, IconBtn, List, Loading, Note, Row, Screen, Sheet, T, toast } from '@/components/ui';
import { LIFT_SHORT, LIFTS, makeId, niceDate, type Video } from '@/engine';
import { barStats } from '@/engine/track';
import { client, friendly, useAccount } from '@/services/account';
import { dropVideo, keepBlob, readVideo, videoSize } from '@/services/media';
import { get, useDb } from '@/store';
import { c, useLayout } from '@/theme';

const TAGS = ['Good rep', 'Depth', 'Bar path', 'Brace', 'Lockout', 'Grip', 'Speed', 'Competition', 'Failed'];

export default function VideoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useDb();
  const v = db.videos[id];
  const url = usePlayable(v?.uri);
  if (!v) return <Screen title="Not found"><Empty icon="video" title="This video is gone" text="It was deleted." action="Videos" onPress={() => router.replace('/videos')} /></Screen>;
  return (
    <Screen title={v.title} sub={`${niceDate(v.date, true)}${v.lift !== 'other' ? `, ${LIFT_SHORT[v.lift].toLowerCase()}` : ''}`} narrow tint={c.orange}>
      {url === undefined ? <Loading /> : url === null ? <Missing v={v} /> : <Player key={url} v={v} url={url} />}
      <Details v={v} url={url ?? null} />
    </Screen>
  );
}

function Missing({ v }: { v: Video }) {
  const user = useAccount((s) => s.user);
  const [busy, setBusy] = useState(false);
  const fetchIt = async () => {
    if (!client || !v.cloudPath) return;
    setBusy(true);
    try {
      const { data, error } = await client.storage.from('videos').download(v.cloudPath);
      if (error) throw error;
      get().patch('videos', v.id, { uri: await keepBlob(v.id, data) });
    } catch (e) {
      toast(friendly(e), 'bad');
    }
    setBusy(false);
  };
  return v.cloudPath && user ? <Empty icon="cloud" title="Backed up" text="This video is in your account but not on this device." action={busy ? 'Downloading' : 'Download'} onPress={() => void fetchIt()} /> : <Empty icon="video" title="Not on this device" text="It was added on another device and not backed up. Your notes are still here." />;
}

function Player({ v, url }: { v: Video; url: string }) {
  const p = usePlayer(url);
  const { height } = useLayout();
  const [text, setText] = useState('');
  const [track, setTrack] = useState<number | null>(null);
  const st = v.path ? barStats(v.path.points, v.path.plateFrac) : null;
  const marks = [...v.marks].sort((a, b) => a.t - b.t);
  const add = () => {
    if (!text.trim()) return;
    get().patch('videos', v.id, { marks: [...v.marks, { id: makeId(), t: Math.round(p.currentTime * 100) / 100, text: text.trim() }] });
    setText('');
  };
  return (
    <View style={{ gap: 14 }}>
      <VideoBox player={p} path={v.path?.points} size={v.w && v.h ? { w: v.w, h: v.h } : undefined} style={{ height: Math.min(520, height * 0.5) }} />
      <Controls player={p} />
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-end' }}><Field style={{ flex: 1 }} label="Note at this moment" value={text} onChange={setText} placeholder="Hips rise early" max={300} /><Btn small title="Add" disabled={!text.trim()} onPress={add} style={{ minHeight: 52 }} /></View>
      {marks.length ? <List>{marks.map((m, i) => <Row key={m.id} title={m.text} sub={`${m.t.toFixed(2)} s`} icon="clock" onPress={() => { p.pause(); seekTo(p, m.t); }} right={<IconBtn name="trash" label="Delete note" size={18} color={c.mute} onPress={() => get().patch('videos', v.id, { marks: v.marks.filter((x) => x.id !== m.id) })} />} last={i === marks.length - 1} />)}</List> : null}
      <View style={{ gap: 10 }}>
        <Head right={<Btn small kind="ghost" title={v.path ? 'Track again' : 'Track'} onPress={() => { p.pause(); setTrack(p.currentTime); }} />} style={{ marginBottom: 0 }}>Bar path</Head>
        {st ? (
          <>
            <Grid min={110} cells={[{ label: 'Range', value: `${Math.round(st.romCm)} cm` }, { label: 'Sideways drift', value: `${Math.round(st.driftCm)} cm` }, { label: 'Reps seen', value: String(st.reps.length) }, ...(st.reps[0] ? [{ label: 'Average speed', value: `${(st.reps.reduce((a, r) => a + r.speed, 0) / st.reps.length).toFixed(2)} m/s`, sub: 'upwards' }] : [])]} />
            {st.reps.length ? <List>{st.reps.map((r, i) => <Row key={i} title={`Rep ${i + 1}`} sub={`${r.seconds.toFixed(2)} s up, ${Math.round(r.romCm)} cm`} right={<T k="num" size={19}>{r.speed.toFixed(2)} m/s</T>} onPress={() => { p.pause(); seekTo(p, r.start); }} last={i === st.reps.length - 1} />)}</List> : null}
          </>
        ) : null}
        <Note>Estimates from one camera. Angle, lens, frame rate and a hidden bar end all change them. They do not judge depth, validate technique or assess injury.</Note>
      </View>
      <Sheet open={track !== null} onClose={() => setTrack(null)} title="Track the bar">{track !== null ? <BarTracker url={url} start={track} onDone={(points, plateFrac, lost) => { get().patch('videos', v.id, { path: { points: points.slice(0, 900), plateFrac } }); setTrack(null); seekTo(p, points[0][0]); toast(lost ? 'The bar was lost part way, so only the first part is shown' : 'Bar path added', lost ? 'info' : 'good'); }} /> : null}</Sheet>
    </View>
  );
}

function Details({ v, url }: { v: Video; url: string | null }) {
  const user = useAccount((s) => s.user);
  const [busy, setBusy] = useState(false);
  const up = (p: Partial<Video>) => get().patch('videos', v.id, p);
  const backup = async () => {
    if (!client || !user || !v.uri) return;
    setBusy(true);
    try {
      if ((await videoSize(v.uri)) > 200e6) throw new Error('Backups are limited to 200 MB per video.');
      const f = await readVideo(v.uri);
      const path = `${user.id}/${v.id}.mp4`;
      const { error } = await client.storage.from('videos').upload(path, f.data, { contentType: f.type, upsert: true });
      if (error) throw error;
      up({ cloudPath: path });
      toast('Backed up');
    } catch (e) {
      toast(friendly(e), 'bad');
    }
    setBusy(false);
  };
  const remove = async () => {
    if (!(await confirm('Delete this video?', 'The video and its notes are removed, including any backup.', 'Delete', true))) return;
    if (v.cloudPath && client) await client.storage.from('videos').remove([v.cloudPath]).catch(() => {});
    await dropVideo(v.uri).catch(() => {});
    get().remove('videos', v.id);
    router.replace('/videos');
  };
  return (
    <View style={{ gap: 14 }}>
      <Field label="Title" value={v.title} onChange={(title) => up({ title: title || 'Lift' })} max={80} />
      <View style={{ gap: 8 }}><T k="strong">Lift</T><Chips options={[...LIFTS.map((l) => ({ v: l as Video['lift'], label: LIFT_SHORT[l] })), { v: 'other' as Video['lift'], label: 'Other' }]} value={v.lift} onChange={(lift) => up({ lift })} /></View>
      <View style={{ gap: 8 }}><T k="strong">Technique tags</T><Chips multi options={TAGS.map((t) => ({ v: t, label: t }))} value={v.tags} onChange={(t) => up({ tags: v.tags.includes(t) ? v.tags.filter((x) => x !== t) : [...v.tags, t] })} /></View>
      <Field label="Observations" value={v.notes ?? ''} onChange={(notes) => up({ notes })} multiline />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Btn small kind="ghost" icon="compare" title="Compare" onPress={() => go(`/compare?a=${v.id}`)} />
        {v.workoutId && get().db.workouts[v.workoutId] ? <Btn small kind="ghost" title="Open session" onPress={() => go(`/session/${v.workoutId}`)} /> : null}
        {user && url ? <Btn small kind="ghost" icon="cloud" busy={busy} title={v.cloudPath ? 'Back up again' : 'Back up'} onPress={() => void backup()} /> : null}
        <Btn small kind="danger" icon="trash" title="Delete" onPress={() => void remove()} />
      </View>
    </View>
  );
}
