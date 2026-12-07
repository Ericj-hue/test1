import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ExercisePicker } from '@/components/ExercisePicker';
import { Badge, Button, Field, IconButton, ListRow, Note, Panel, Row, Screen, Segmented, T } from '@/components/ui';
import { exerciseName } from '@/data/exercises';
import { uid } from '@/lib/id';
import type { Program } from '@/lib/types';
import { confirmMsg } from '@/services/dialog';
import { useStore } from '@/store';
import { color, space } from '@/theme';

type Split = Program['split'];
const it = (exerciseId: string, sets: number, reps: string, rpe?: number) => ({ id: uid('i_'), exerciseId, sets, reps, rpe });

const TEMPLATES: Record<Exclude<Split, 'custom'>, () => Omit<Program, 'id'>> = {
  powerlifting: () => ({ name: 'Powerlifting 4-day', split: 'powerlifting', days: [
    { id: uid('d_'), name: 'Squat / Bench', items: [it('low-bar-squat', 4, '5', 7), it('competition-bench', 4, '5', 7), it('barbell-row', 3, '8')] },
    { id: uid('d_'), name: 'Deadlift / OHP', items: [it('conventional-deadlift', 3, '4', 7), it('overhead-press', 3, '6'), it('lat-pulldown', 3, '10')] },
    { id: uid('d_'), name: 'Bench volume', items: [it('competition-bench', 5, '4', 8), it('close-grip-bench', 3, '6'), it('face-pull', 3, '15')] },
    { id: uid('d_'), name: 'Squat variation', items: [it('pause-squat', 3, '3', 7), it('romanian-deadlift', 3, '8'), it('leg-curl', 3, '12')] },
  ] }),
  ppl: () => ({ name: 'Push / Pull / Legs', split: 'ppl', days: [
    { id: uid('d_'), name: 'Push', items: [it('flat-bench-press', 4, '6-8'), it('overhead-press', 3, '8'), it('lateral-raise', 3, '12-15'), it('triceps-pushdown', 3, '12')] },
    { id: uid('d_'), name: 'Pull', items: [it('barbell-row', 4, '8'), it('pull-up', 3, '6-10'), it('face-pull', 3, '15'), it('barbell-curl', 3, '10')] },
    { id: uid('d_'), name: 'Legs', items: [it('high-bar-squat', 4, '6-8'), it('romanian-deadlift', 3, '8'), it('leg-press', 3, '12'), it('calf-raise', 3, '15')] },
  ] }),
  'upper-lower': () => ({ name: 'Upper / Lower', split: 'upper-lower', days: [
    { id: uid('d_'), name: 'Upper', items: [it('flat-bench-press', 4, '6'), it('barbell-row', 4, '8'), it('overhead-press', 3, '8'), it('lat-pulldown', 3, '10')] },
    { id: uid('d_'), name: 'Lower', items: [it('high-bar-squat', 4, '6'), it('romanian-deadlift', 3, '8'), it('lunge', 3, '10'), it('calf-raise', 3, '15')] },
  ] }),
  'full-body': () => ({ name: 'Full body 3×', split: 'full-body', days: [
    { id: uid('d_'), name: 'Full body A', items: [it('high-bar-squat', 3, '5'), it('flat-bench-press', 3, '5'), it('barbell-row', 3, '8')] },
    { id: uid('d_'), name: 'Full body B', items: [it('conventional-deadlift', 3, '5'), it('overhead-press', 3, '6'), it('pull-up', 3, '8')] },
  ] }),
  bro: () => ({ name: 'Body-part split', split: 'bro', days: ['Chest', 'Back', 'Shoulders', 'Arms', 'Legs'].map((name) => ({ id: uid('d_'), name, items: [] })) }),
};

export default function ProgramScreen() {
  const programs = useStore((s) => s.programs);
  const activeId = useStore((s) => s.activeProgramId);
  const save = useStore((s) => s.saveProgram);
  const remove = useStore((s) => s.deleteProgram);
  const setActive = useStore((s) => s.setActiveProgram);
  const [editing, setEditing] = useState<string | null>(activeId ?? null);
  const [picker, setPicker] = useState<string | null>(null);
  const program = programs.find((p) => p.id === editing);

  const create = (split: Split) => {
    const base = split === 'custom' ? { name: 'Custom program', split, days: [{ id: uid('d_'), name: 'Day 1', items: [] }] } : TEMPLATES[split]();
    const p = { id: uid('p_'), ...base };
    save(p);
    setEditing(p.id);
  };
  const update = (patch: Partial<Program>) => program && save({ ...program, ...patch });

  return (
    <Screen back label="Training management" title="Training program">
      {programs.length > 0 && (
        <Panel label="Your programs">
          {programs.map((p) => (
            <ListRow key={p.id} title={p.name} subtitle={`${p.split} · ${p.days.length} days`} right={p.id === activeId ? <Badge text="Current" /> : undefined} onPress={() => setEditing(p.id)} />
          ))}
        </Panel>
      )}
      <Panel label="Create from template">
        <Row wrap gap={space.sm}>
          {(['powerlifting', 'ppl', 'upper-lower', 'full-body', 'bro', 'custom'] as Split[]).map((s) => (
            <Button key={s} small variant="secondary" title={s === 'ppl' ? 'PPL' : s.replace('-', '/')} onPress={() => create(s)} />
          ))}
        </Row>
        <T v="small">Templates are starting points with conventional set and rep ranges. Edit anything; you decide the programming.</T>
      </Panel>

      {program && (
        <>
          <Panel label="Edit program">
            <Field label="Name" value={program.name} onChangeText={(name) => update({ name })} />
            <Field label="Program notes" value={program.notes ?? ''} onChangeText={(notes) => update({ notes })} multiline />
            <Row>
              {program.id !== activeId && <Button small title="Set as current" onPress={() => setActive(program.id)} />}
              <Button small variant="danger" title="Delete" onPress={() => confirmMsg('Delete program?', 'Logged sessions are not affected.', () => { remove(program.id); setEditing(null); })} />
            </Row>
          </Panel>
          {program.days.map((d) => (
            <Panel key={d.id} title={d.name} action={<Button small variant="secondary" title="Start" onPress={() => router.push(`/session/new?programDay=${d.id}` as Href)} />}>
              <Field label="Day name" value={d.name} onChangeText={(name) => update({ days: program.days.map((x) => (x.id === d.id ? { ...x, name } : x)) })} />
              {d.items.map((i) => (
                <View key={i.id} style={{ gap: space.xs }}>
                  <Row>
                    <T v="heading" style={{ flex: 1, fontSize: 14 }}>{exerciseName(i.exerciseId)}</T>
                    <IconButton icon="close" size={14} label="Remove" tint={color.textMuted} onPress={() => update({ days: program.days.map((x) => (x.id === d.id ? { ...x, items: x.items.filter((y) => y.id !== i.id) } : x)) })} />
                  </Row>
                  <Row>
                    {(['sets', 'reps', 'rpe', 'restS'] as const).map((k) => (
                      <Field key={k} style={{ flex: 1 }} label={k === 'restS' ? 'Rest s' : k.toUpperCase()} value={i[k] != null ? String(i[k]) : ''} keyboardType="numbers-and-punctuation"
                        onChangeText={(t) => update({ days: program.days.map((x) => (x.id === d.id ? { ...x, items: x.items.map((y) => (y.id === i.id ? { ...y, [k]: k === 'reps' ? t : t ? parseFloat(t) || 0 : undefined } : y)) } : x)) })} />
                    ))}
                  </Row>
                </View>
              ))}
              <Button small variant="ghost" icon="plus" title="Add exercise" onPress={() => setPicker(d.id)} />
            </Panel>
          ))}
          <Button variant="secondary" icon="plus" title="Add day" onPress={() => update({ days: [...program.days, { id: uid('d_'), name: `Day ${program.days.length + 1}`, items: [] }] })} />
          <Segmented label="Split" options={[{ value: 'powerlifting', label: 'PL' }, { value: 'ppl', label: 'PPL' }, { value: 'upper-lower', label: 'U/L' }, { value: 'full-body', label: 'Full' }, { value: 'bro', label: 'Bro' }, { value: 'custom', label: 'Custom' }]} value={program.split} onChange={(split) => update({ split })} />
        </>
      )}
      <Note tone="limit">An AI-assisted program generator is not included yet. Program import uses the data import in Settings (JSON).</Note>
      <ExercisePicker visible={!!picker} onClose={() => setPicker(null)} onPick={(exerciseId) => program && update({ days: program.days.map((x) => (x.id === picker ? { ...x, items: [...x.items, it(exerciseId, 3, '8')] } : x)) })} />
    </Screen>
  );
}
