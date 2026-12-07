import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';

import { ExercisePicker } from '@/components/ExercisePicker';
import { Button, Field, ListRow, Note, Panel, Screen, Segmented } from '@/components/ui';
import { exerciseName } from '@/data/exercises';
import { uid } from '@/lib/id';
import type { Experiment } from '@/lib/types';
import { useStore } from '@/store';

export default function NewExperiment() {
  const params = useLocalSearchParams<{ q?: string; exercise?: string; b?: string }>();
  const save = useStore((s) => s.saveExperiment);
  const [question, setQuestion] = useState(params.q ?? '');
  const [exerciseId, setExerciseId] = useState(params.exercise || 'competition-bench');
  const [a, setA] = useState('Current approach');
  const [b, setB] = useState(params.b ?? '');
  const [metric, setMetric] = useState<Experiment['metric']>('e1rm');
  const [controlled, setControlled] = useState('Same time of day, same warm-up, similar loads');
  const [picker, setPicker] = useState(false);
  const ok = question.trim() && a.trim() && b.trim();
  return (
    <Screen back label="Experiment lab" title="Design an experiment">
      <Panel label="Research question">
        <Field label="Question" value={question} onChangeText={setQuestion} placeholder="e.g. Does paused bench improve my bench at the same RPE?" multiline />
        <ListRow title={exerciseName(exerciseId)} subtitle="Exercise measured — tap to change" onPress={() => setPicker(true)} />
      </Panel>
      <Panel label="Variables">
        <Field label="Condition A (baseline)" value={a} onChangeText={setA} />
        <Field label="Condition B (change)" value={b} onChangeText={setB} placeholder="e.g. Paused reps" />
        <Segmented label="Outcome metric" options={[{ value: 'e1rm', label: 'Est. 1RM' }, { value: 'mean-velocity', label: 'Velocity' }, { value: 'rpe', label: 'RPE' }, { value: 'tonnage', label: 'Tonnage' }]} value={metric} onChange={setMetric} />
        <Field label="Training conditions kept the same" value={controlled} onChangeText={setControlled} multiline />
      </Panel>
      <Note>Alternate the conditions (A, B, A, B…) rather than doing all of A then all of B, so a general trend in your strength doesn’t look like an effect. Aim for 4+ sessions each.</Note>
      <Button
        title="Start experiment"
        icon="flask"
        disabled={!ok}
        onPress={() => {
          const id = uid('x_');
          save({ id, createdAt: new Date().toISOString(), question: question.trim(), exerciseId, conditionA: a.trim(), conditionB: b.trim(), metric, controlled: controlled.trim(), status: 'running' });
          router.replace(`/experiments/${id}` as Href);
        }}
      />
      <ExercisePicker visible={picker} onClose={() => setPicker(false)} onPick={setExerciseId} />
    </Screen>
  );
}
