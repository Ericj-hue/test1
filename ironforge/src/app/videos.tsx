import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ExercisePicker } from '@/components/ExercisePicker';
import { Btn, Chips, Empty, Field, go, Head, List, Note, Row, Screen, T, toast } from '@/components/ui';
import { fmt, groupBy, LIFT_SHORT, LIFTS, makeId, niceDate, type Lift, type Video } from '@/engine';
import { keepVideo } from '@/services/media';
import { get, useData, useUnit } from '@/store';
import { updateSet } from '@/store/actions';
import { c, LIFT_TEXT } from '@/theme';

export default function Videos() {
  const q = useLocalSearchParams<{ set?: string; workout?: string; exercise?: string; kg?: string; reps?: string; lift?: string }>();
  const d = useData();
  const u = useUnit();
  const [f, setF] = useState<string>(q.lift ?? 'all');
  const [s, setS] = useState('');
  const [busy, setBusy] = useState(false);
  const [ex, setEx] = useState<string | undefined>(q.exercise);
  const [pick, setPick] = useState(false);
  const all = Object.values(d.db.videos).sort((a, b) => b.date - a.date);
  const list = all.filter((v) => (f === 'all' || v.lift === f) && (!s || `${v.title} ${v.tags.join(' ')} ${v.notes ?? ''} ${d.ex[v.exerciseId ?? '']?.name ?? ''}`.toLowerCase().includes(s.toLowerCase())));
  const groups = Object.entries(groupBy(list, (v) => v.lift));
  const add = async (camera: boolean) => {
    try {
      if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) return toast('Allow the camera to record a lift', 'bad');
      const o: ImagePicker.ImagePickerOptions = { mediaTypes: ['videos'], quality: 0.7, videoMaxDuration: 120 };
      const r = camera ? await ImagePicker.launchCameraAsync(o) : await ImagePicker.launchImageLibraryAsync(o);
      const a = r.canceled ? null : r.assets[0];
      if (!a) return;
      if (a.fileSize && a.fileSize > 400e6) return toast('That video is over 400 MB. Trim it first.', 'bad');
      setBusy(true);
      const id = makeId();
      const uri = await keepVideo(id, a.uri);
      const e = ex ? d.ex[ex] : undefined;
      const kg = Number(q.kg) || undefined;
      const reps = Number(q.reps) || undefined;
      const v: Video = { id, modifiedAt: 0, title: `${e?.name ?? 'Lift'}${kg ? ` ${fmt(kg, u)}${reps ? ` × ${reps}` : ''}` : ''}`, lift: e && e.category !== 'accessory' ? e.category : f !== 'all' && f !== 'other' ? (f as Lift) : 'other', exerciseId: ex, date: Date.now(), workoutId: q.workout, setId: q.set, kg, reps, marks: [], tags: [], uri, ...(a.width && a.height ? { w: a.width, h: a.height } : {}) };
      get().put('videos', v);
      if (q.workout && q.set) {
        const x = d.db.workouts[q.workout]?.exercises.find((y) => y.sets.some((z) => z.id === q.set));
        if (x) updateSet(q.workout, x.id, q.set, { videoId: id });
      }
      setBusy(false);
      go(`/video/${id}`);
    } catch (e) {
      setBusy(false);
      toast((e as Error).message || 'Could not add that video', 'bad');
    }
  };
  return (
    <Screen title="Video library" sub="Review technique, tag it, compare attempts." narrow tint={c.orange}>
      {q.set ? <Note title="For this set">The video will be attached to {ex ? d.ex[ex]?.name : 'the set'}{q.kg ? `, ${fmt(Number(q.kg), u)} × ${q.reps}` : ''}.</Note> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Btn title="Add from library" icon="plus" busy={busy} onPress={() => void add(false)} />
        <Btn title="Record" icon="video" kind="ghost" disabled={busy} onPress={() => void add(true)} />
        <Btn title={ex ? (d.ex[ex]?.name ?? 'Exercise') : 'Choose exercise'} kind="ghost" onPress={() => setPick(true)} />
        {all.length > 1 ? <Btn title="Compare two" icon="compare" kind="ghost" onPress={() => go('/compare')} /> : null}
      </View>
      <Field value={s} onChange={setS} placeholder="Search titles, tags or exercises" />
      <Chips wrap={false} options={[{ v: 'all', label: 'All' }, ...LIFTS.map((l) => ({ v: l as string, label: LIFT_SHORT[l] })), { v: 'other', label: 'Other' }]} value={f} onChange={setF} />
      {groups.length ? groups.map(([l, vs]) => (
        <View key={l}>
          <Head>{l === 'other' ? 'Other' : LIFT_SHORT[l as Lift]}</Head>
          <List>{vs.map((v, i) => <Row key={v.id} icon="video" color={LIFT_TEXT[v.lift as Lift] ?? c.silver} title={v.title} sub={[niceDate(v.date, true), `${v.marks.length} note${v.marks.length === 1 ? '' : 's'}`, ...v.tags].join(', ')} right={v.cloudPath ? <T k="label">Backed up</T> : undefined} onPress={() => go(`/video/${v.id}`)} last={i === vs.length - 1} />)}</List>
        </View>
      )) : <Empty icon="video" title={all.length ? 'Nothing matches' : 'No videos yet'} text={all.length ? 'Try another filter.' : 'Film side-on at hip height, with the whole bar in view.'} />}
      <Note>Videos stay on this device unless you back one up to your account. They are never public.</Note>
      {pick ? <ExercisePicker open onClose={() => setPick(false)} title="Exercise in the video" onPick={(id) => { setEx(id); setPick(false); }} /> : null}
    </Screen>
  );
}
