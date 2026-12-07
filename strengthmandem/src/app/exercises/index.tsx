import { router, type Href } from 'expo-router';
import { useMemo, useState } from 'react';

import { Button, Chips, Field, ListRow, Panel, Screen, Segmented, T } from '@/components/ui';
import { allExercises, type Equipment, type MuscleGroup, type Pattern } from '@/data/exercises';
import { useStore } from '@/store';

type By = 'group' | 'pattern' | 'equipment' | 'category';

export default function ExerciseLibrary() {
  useStore((s) => s.customExercises);
  const [q, setQ] = useState('');
  const [by, setBy] = useState<By>('group');
  const [purpose, setPurpose] = useState<string[]>([]);
  const list = useMemo(() => allExercises().filter((e) => e.name.toLowerCase().includes(q.trim().toLowerCase()) && (!purpose.length || purpose.some((p) => e.purpose.includes(p)))), [q, purpose]);
  const groups = useMemo(() => {
    const m = new Map<string, typeof list>();
    for (const e of list) {
      const key = String(e[by] as MuscleGroup | Pattern | Equipment | string);
      m.set(key, [...(m.get(key) ?? []), e]);
    }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [list, by]);
  return (
    <Screen back label="Science" title="Exercise library" right={<Button small variant="secondary" title="Custom" icon="plus" onPress={() => router.push('/exercises/new')} />}>
      <Field label="Search" value={q} onChangeText={setQ} placeholder="Search exercises" />
      <Segmented label="Organise by" options={[{ value: 'group', label: 'Muscle' }, { value: 'pattern', label: 'Pattern' }, { value: 'equipment', label: 'Equipment' }, { value: 'category', label: 'Category' }]} value={by} onChange={setBy} />
      <Chips label="Training purpose" options={['strength', 'hypertrophy', 'technique', 'power', 'endurance'].map((v) => ({ value: v, label: v }))} selected={purpose} onToggle={(v) => setPurpose(purpose.includes(v) ? purpose.filter((x) => x !== v) : [...purpose, v])} />
      {groups.map(([key, items]) => (
        <Panel key={key} label={key.replace('-', ' ')}>
          {items.map((e) => (
            <ListRow key={e.id} title={e.name} subtitle={`${e.primary.slice(0, 2).join(', ') || '—'}${e.custom ? ' · custom' : ''}${e.difficulty ? ` · ${'●'.repeat(e.difficulty)}${'○'.repeat(3 - e.difficulty)}` : ''}`} onPress={() => router.push(`/exercises/${e.id}` as Href)} />
          ))}
        </Panel>
      ))}
      {!groups.length && <T v="small">No exercises match.</T>}
    </Screen>
  );
}
