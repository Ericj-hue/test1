import { useLocalSearchParams } from 'expo-router';
import { goBack } from '@/components/nav';
import { useState } from 'react';
import { Alert, Platform, Pressable, View } from 'react-native';

import { ExercisePicker } from '@/components/ExercisePicker';
import { Button, Chips, Field, IconButton, NumberField, Note, Panel, Row, Screen, Segmented, T } from '@/components/ui';
import { exerciseName } from '@/data/exercises';
import { useUnits } from '@/hooks/useUnits';
import { isoDay } from '@/lib/dates';
import { uid } from '@/lib/id';
import { estimate1RM, rpeToRir } from '@/lib/strength';
import type { LoggedExercise, LoggedSet, TrainingSession, VelocitySource } from '@/lib/types';
import { velocityLoss } from '@/lib/vbt';
import { useStore } from '@/store';
import { color, space } from '@/theme';

function confirm(title: string, message: string, onOk: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n\n${message}`)) onOk();
  } else Alert.alert(title, message, [{ text: 'Cancel', style: 'cancel' }, { text: 'Discard', style: 'destructive', onPress: onOk }]);
}

export default function LogSession() {
  const { id, programDay } = useLocalSearchParams<{ id?: string; programDay?: string }>();
  const existing = useStore((s) => s.sessions.find((x) => x.id === id));
  const programs = useStore((s) => s.programs);
  const experiments = useStore((s) => s.experiments).filter((e) => e.status === 'running');
  const settings = useStore((s) => s.settings);
  const save = useStore((s) => s.saveSession);
  const u = useUnits();

  const [session, setSession] = useState<TrainingSession>(() => {
    if (existing) return existing;
    const day = programs.flatMap((p) => p.days).find((d) => d.id === programDay);
    return {
      id: uid('s_'),
      date: new Date().toISOString(),
      title: day?.name ?? 'Training session',
      exercises:
        day?.items.map((it) => ({
          id: uid('e_'),
          exerciseId: it.exerciseId,
          sets: Array.from({ length: it.sets }, () => ({ id: uid('x_'), weight: 0, reps: parseInt(it.reps, 10) || 0, rpe: it.rpe })),
        })) ?? [],
    };
  });
  const [dateText, setDateText] = useState(isoDay(session.date));
  const [picker, setPicker] = useState(false);

  const update = (patch: Partial<TrainingSession>) => setSession((s) => ({ ...s, ...patch }));
  const updateExercise = (eid: string, fn: (e: LoggedExercise) => LoggedExercise) =>
    setSession((s) => ({ ...s, exercises: s.exercises.map((e) => (e.id === eid ? fn(e) : e)) }));
  const updateSet = (eid: string, sid: string, patch: Partial<LoggedSet>) =>
    updateExercise(eid, (e) => ({ ...e, sets: e.sets.map((x) => (x.id === sid ? { ...x, ...patch } : x)) }));

  const onSave = () => {
    const d = new Date(`${dateText}T${new Date(session.date).toTimeString().slice(0, 8)}`);
    const cleaned: TrainingSession = {
      ...session,
      date: Number.isNaN(d.getTime()) ? session.date : d.toISOString(),
      exercises: session.exercises.map((e) => ({ ...e, sets: e.sets.filter((x) => x.reps > 0) })).filter((e) => e.sets.length),
    };
    if (!cleaned.exercises.length) {
      if (Platform.OS === 'web') window.alert('Add at least one set with reps.');
      else Alert.alert('Nothing to save', 'Add at least one set with reps.');
      return;
    }
    save(cleaned);
    goBack('/');
  };

  return (
    <Screen
      back
      label={existing ? 'Edit session' : 'Log session'}
      title={session.title || 'Training session'}
      right={<Button small title="Save" icon="check" onPress={onSave} />}>
      <Panel>
        <Field label="Title" value={session.title} onChangeText={(title) => update({ title })} />
        <Field label="Date" value={dateText} onChangeText={setDateText} placeholder="yyyy-mm-dd" hint="Format yyyy-mm-dd" />
        <Row>
          <NumberField style={{ flex: 1 }} label="Session RPE" value={session.sessionRpe} onChange={(sessionRpe) => update({ sessionRpe })} hint="1–10, whole session" />
          <NumberField style={{ flex: 1 }} label="Duration" unit="min" value={session.durationMin} onChange={(durationMin) => update({ durationMin })} />
        </Row>
      </Panel>

      {session.exercises.map((e) => (
        <ExerciseBlock key={e.id} exercise={e} u={u} vlThreshold={settings.velocityLossThreshold}
          onRemove={() => update({ exercises: session.exercises.filter((x) => x.id !== e.id) })}
          onAddSet={() => updateExercise(e.id, (ex) => ({ ...ex, sets: [...ex.sets, { ...(ex.sets[ex.sets.length - 1] ?? { weight: 0, reps: 5 }), id: uid('x_'), repVelocities: undefined, warmup: false }] }))}
          onRemoveSet={(sid) => updateExercise(e.id, (ex) => ({ ...ex, sets: ex.sets.filter((x) => x.id !== sid) }))}
          onSet={(sid, patch) => updateSet(e.id, sid, patch)}
          formula={settings.formula}
        />
      ))}

      <Button variant="secondary" title="Add exercise" icon="plus" onPress={() => setPicker(true)} />

      {experiments.length > 0 && (
        <Panel label="Training experiment" title="Tag this session">
          <Chips
            options={experiments.map((x) => ({ value: x.id, label: x.question }))}
            selected={session.experimentId ? [session.experimentId] : []}
            onToggle={(v) => update({ experimentId: session.experimentId === v ? undefined : v, experimentCondition: session.experimentId === v ? undefined : 'A' })}
          />
          {session.experimentId && (() => {
            const exp = experiments.find((x) => x.id === session.experimentId)!;
            return (
              <Segmented
                label="Condition"
                options={[{ value: 'A', label: `A: ${exp.conditionA}` }, { value: 'B', label: `B: ${exp.conditionB}` }]}
                value={session.experimentCondition ?? 'A'}
                onChange={(experimentCondition) => update({ experimentCondition })}
              />
            );
          })()}
        </Panel>
      )}

      <Field label="Notes" value={session.notes ?? ''} onChangeText={(notes) => update({ notes })} multiline placeholder="Sleep, cues, how it felt…" />
      <Button title="Save session" icon="check" onPress={onSave} />
      {!existing && session.exercises.length > 0 && (
        <Button variant="ghost" title="Discard" onPress={() => confirm('Discard session?', 'Nothing will be saved.', () => goBack('/'))} />
      )}
      <ExercisePicker visible={picker} onClose={() => setPicker(false)} onPick={(exerciseId) => update({ exercises: [...session.exercises, { id: uid('e_'), exerciseId, sets: [{ id: uid('x_'), weight: 0, reps: 5 }] }] })} />
    </Screen>
  );
}

function ExerciseBlock({
  exercise,
  u,
  onRemove,
  onAddSet,
  onRemoveSet,
  onSet,
  formula,
  vlThreshold,
}: {
  exercise: LoggedExercise;
  u: ReturnType<typeof useUnits>;
  onRemove: () => void;
  onAddSet: () => void;
  onRemoveSet: (id: string) => void;
  onSet: (id: string, patch: Partial<LoggedSet>) => void;
  formula: Parameters<typeof estimate1RM>[2];
  vlThreshold: number;
}) {
  const [openVelocity, setOpenVelocity] = useState<string | null>(null);
  return (
    <Panel title={exerciseName(exercise.exerciseId)} action={<IconButton icon="trash" label="Remove exercise" tint={color.textMuted} onPress={onRemove} />}>
      <Row gap={space.sm}>
        <T v="label" style={{ width: 22 }}>#</T>
        <T v="label" style={{ flex: 1.3 }}>{`Load (${u.unit})`}</T>
        <T v="label" style={{ flex: 1 }}>Reps</T>
        <T v="label" style={{ flex: 1 }}>RPE</T>
        <View style={{ width: 72 }} />
      </Row>
      {exercise.sets.map((s, i) => {
        const vl = s.repVelocities ? velocityLoss(s.repVelocities) : null;
        return (
          <View key={s.id} style={{ gap: space.sm }}>
            <Row gap={space.sm}>
              <Pressable accessibilityLabel={s.warmup ? 'Warm-up set, tap to mark as working' : 'Working set, tap to mark as warm-up'} onPress={() => onSet(s.id, { warmup: !s.warmup })} style={{ width: 22 }}>
                <T v="label" style={{ color: s.warmup ? color.warning : color.textDim }}>{s.warmup ? 'W' : String(i + 1)}</T>
              </Pressable>
              <SmallNum value={s.weight ? round1(u.fromKg(s.weight)) : undefined} onChange={(v) => onSet(s.id, { weight: v ? u.toKg(v) : 0 })} flex={1.3} label="Load" />
              <SmallNum value={s.reps || undefined} onChange={(v) => onSet(s.id, { reps: v ? Math.round(v) : 0 })} label="Reps" />
              <SmallNum value={s.rpe} onChange={(v) => onSet(s.id, { rpe: v, rir: v != null ? rpeToRir(v) : undefined })} label="RPE" />
              <IconButton icon="target" size={18} label="Velocity" tint={s.repVelocities?.length ? color.cyan : color.textMuted} onPress={() => setOpenVelocity(openVelocity === s.id ? null : s.id)} />
              <IconButton icon="close" size={16} label="Remove set" tint={color.textMuted} onPress={() => onRemoveSet(s.id)} />
            </Row>
            {s.weight > 0 && s.reps > 0 && s.reps <= 12 && !s.warmup && (
              <T v="small" style={{ paddingLeft: 30 }}>{`e1RM ${u.w(estimate1RM(s.weight, s.reps, formula))} (estimate)${s.rpe ? ` · RIR ${rpeToRir(s.rpe)}` : ''}${vl != null ? ` · VL ${vl.toFixed(0)}%` : ''}`}</T>
            )}
            {vl != null && vl >= vlThreshold && <Note tone="warning">{`Velocity loss ${vl.toFixed(0)}% passed your ${vlThreshold}% threshold — information, not a rule.`}</Note>}
            {openVelocity === s.id && <VelocityEditor set={s} onChange={(patch) => onSet(s.id, patch)} />}
          </View>
        );
      })}
      <Button small variant="secondary" title="Add set" icon="plus" onPress={onAddSet} />
    </Panel>
  );
}

const round1 = (x: number) => Math.round(x * 10) / 10;

function SmallNum({ value, onChange, flex = 1, label }: { value: number | undefined; onChange: (v: number | undefined) => void; flex?: number; label: string }) {
  return (
    <View style={{ flex }}>
      <NumberField label="" value={value} onChange={onChange} accessibilityLabel={label} style={{ gap: 0 }} />
    </View>
  );
}

function VelocityEditor({ set, onChange }: { set: LoggedSet; onChange: (patch: Partial<LoggedSet>) => void }) {
  const [text, setText] = useState(set.repVelocities?.join(', ') ?? '');
  return (
    <View style={{ gap: space.sm, paddingLeft: 30 }}>
      <Field
        label="Mean velocity per rep (m/s)"
        value={text}
        placeholder="0.62, 0.58, 0.51"
        onChangeText={(t) => {
          setText(t);
          const v = t.split(/[,\s]+/).map((x) => parseFloat(x)).filter((x) => x > 0 && x < 5);
          onChange({ repVelocities: v.length ? v : undefined, velocitySource: set.velocitySource ?? 'device' });
        }}
        hint="One value per rep, in order. From a VBT device or a video analysis."
      />
      <Segmented<VelocitySource>
        label="Source"
        options={[{ value: 'device', label: 'VBT device' }, { value: 'video-timing', label: 'Video timing' }, { value: 'video-tracking', label: 'Bar tracking' }]}
        value={set.velocitySource ?? 'device'}
        onChange={(velocitySource) => onChange({ velocitySource })}
      />
    </View>
  );
}
