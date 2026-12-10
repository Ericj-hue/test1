import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { recordTitle, replay } from '@/components/Celebration';
import { catColor } from '@/components/ExercisePicker';
import { sessionSets, sessionTime, sessionVolume, setText, volumeText } from '@/components/session';
import { Btn, confirm, Empty, go, Grid, Head, List, Panel, Row, Screen, T, Tag, toast } from '@/components/ui';
import { avgRpe, fmt, fmtBig, GEAR_LABEL, isHard, KIND_LABEL, loggedSets, niceDate, previousSession, r1 } from '@/engine';
import { rpc, useAccount } from '@/services/account';
import { outcomeText, shareText } from '@/services/share';
import { get, useData, useUnit } from '@/store';
import { repeatWorkout } from '@/store/actions';
import { c, LIFT_TEXT } from '@/theme';

export default function Session() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const d = useData();
  const u = useUnit();
  const user = useAccount((s) => s.user);
  const w = d.db.workouts[id];
  if (!w) return <Screen title="Session not found"><Empty icon="train" title="This session is gone" text="It was deleted." action="Back to training" onPress={() => router.replace('/train')} /></Screen>;
  const recs = d.records.events.filter((e) => e.workoutId === w.id);
  const rpe = avgRpe(loggedSets([w]));
  const planned = w.plan?.filter((p) => p.sets) ?? [];
  const text = `${w.name}, ${niceDate(w.startedAt, true)}\n${w.exercises.map((x) => `${d.ex[x.exerciseId]?.name ?? 'Exercise'}: ${x.sets.filter(isHard).map((s) => setText(s, u)).join(', ')}`).join('\n')}\n${volumeText(w, u)} total. IRONFORGE`;
  const share = async () => {
    const t = outcomeText(await shareText(text));
    if (t) toast(t);
  };
  const post = async () => {
    try {
      await rpc('post_create', { k: 'workout', b: { title: w.name, text: `${sessionSets(w).length} sets, ${fmtBig(sessionVolume(w), 'kg')} kg`, top: w.exercises.slice(0, 3).map((x) => `${d.ex[x.exerciseId]?.name}: ${x.sets.filter(isHard).slice(0, 3).map((s) => setText(s, 'kg')).join(', ')}`) }, aud: 'friends' });
      toast('Posted to friends');
    } catch (e) {
      toast((e as Error).message, 'bad');
    }
  };
  return (
    <Screen title={w.name} sub={niceDate(w.startedAt, true)} tint={c.orange}>
      <Grid min={110} cells={[
        { label: 'Volume', value: volumeText(w, u) }, { label: 'Working sets', value: String(sessionSets(w).length) }, { label: 'Time', value: sessionTime(w) }, { label: 'Average RPE', value: rpe === null ? '–' : String(r1(rpe)) },
      ]} />
      {recs.length ? (
        <View>
          <Head>Records set</Head>
          <List>{recs.map((e, i) => <Row key={e.id} title={recordTitle(e)} sub={`Up from ${fmt(e.previous, u)}. Tap to replay`} icon="trophy" color={e.lift ? LIFT_TEXT[e.lift] : c.orange} right={<T k="num" size={22}>{fmt(e.kg, u)}</T>} onPress={() => replay(e)} last={i === recs.length - 1} />)}</List>
        </View>
      ) : null}
      {planned.length ? (
        <View>
          <Head>Planned and done</Head>
          <List>
            {planned.map((p, i) => {
              const done = w.exercises.filter((x) => x.exerciseId === p.exerciseId).flatMap((x) => x.sets.filter(isHard));
              const kg = done.reduce((a, s) => a + s.kg * s.reps, 0);
              return <Row key={i} title={d.ex[p.exerciseId]?.name ?? 'Exercise'} sub={`${done.length} of ${p.sets} sets${p.kg ? `, ${fmtBig(kg, u)} of ${fmtBig(p.kg, u)} ${u}` : ''}`} right={<Tag color={done.length >= p.sets ? c.good : done.length ? c.warn : c.mute}>{done.length >= p.sets ? 'Done' : done.length ? 'Part' : 'Skipped'}</Tag>} last={i === planned.length - 1} />;
            })}
          </List>
        </View>
      ) : null}
      {w.notes ? <Panel><T k="label">Notes</T><T k="body">{w.notes}</T></Panel> : null}
      <View style={{ gap: 12 }}>
        {w.exercises.map((x) => {
          const prev = previousSession(Object.values(d.db.workouts), x.exerciseId, w.startedAt);
          const t = x.technique;
          return (
            <Panel key={x.id} accent={catColor(d.ex[x.exerciseId])} onPress={() => go(`/exercise/${x.exerciseId}`)} label={d.ex[x.exerciseId]?.name}>
              <T k="h3">{d.ex[x.exerciseId]?.name ?? 'Removed exercise'}</T>
              {t ? <T k="label">{[t.stance, t.grip && `${t.grip} grip`, t.style, t.pauseSec && `${t.pauseSec} s pause`, t.commands && 'commands', t.hold].filter(Boolean).join(', ')}</T> : null}
              {x.sets.map((s, i) => (
                <View key={s.id} style={{ flexDirection: 'row', paddingVertical: 4, gap: 10, alignItems: 'center' }}>
                  <T k="label" style={{ width: 70 }}>{KIND_LABEL[s.kind]}</T>
                  <T k="strong" color={s.missed ? c.bad : s.kind === 'warmup' ? c.dim : undefined} style={{ minWidth: 110 }}>{setText(s, u)}</T>
                  <T k="label" style={{ flex: 1 }} numberOfLines={2}>{[s.gear?.map((g) => GEAR_LABEL[g]).join(', '), s.notes, i && s.rest ? `${s.rest} s rest` : ''].filter(Boolean).join('. ')}</T>
                </View>
              ))}
              {prev ? <T k="label" style={{ marginTop: 6 }}>Before, {niceDate(prev.workout.startedAt)}: {prev.sets.filter(isHard).map((s) => setText(s, u)).join(', ')}</T> : null}
              {x.notes ? <T k="small" style={{ marginTop: 4 }}>{x.notes}</T> : null}
            </Panel>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Btn title="Repeat" icon="copy" onPress={() => go(`/workout/${repeatWorkout(w)}`)} />
        <Btn title="Edit" icon="edit" kind="ghost" onPress={() => go(`/workout/${w.id}`)} />
        <Btn title="Share" icon="share" kind="ghost" onPress={() => void share()} />
        {user ? <Btn title="Post to friends" icon="users" kind="ghost" onPress={() => void post()} /> : null}
        <Btn title="Delete" icon="trash" kind="danger" onPress={() => void confirm('Delete session?', 'Records and volume are worked out again without it.', 'Delete', true).then((ok) => { if (ok) { get().remove('workouts', w.id); router.replace('/history'); toast('Session deleted'); } })} />
      </View>
    </Screen>
  );
}
