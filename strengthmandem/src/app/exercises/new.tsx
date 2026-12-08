import { goBack } from '@/components/nav';
import { useState } from 'react';

import { Button, Field, Screen, Segmented } from '@/components/ui';
import { uid } from '@/lib/id';
import { useStore } from '@/store';

export default function NewExercise() {
  const save = useStore((s) => s.saveCustomExercise);
  const [name, setName] = useState('');
  const [group, setGroup] = useState('legs');
  const [equipment, setEquipment] = useState('barbell');
  const [primary, setPrimary] = useState('');
  const [notes, setNotes] = useState('');
  return (
    <Screen back label="Exercise library" title="Custom exercise">
      <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. Safety-bar squat" />
      <Segmented label="Muscle group" options={['legs', 'chest', 'back', 'shoulders', 'arms', 'core'].map((v) => ({ value: v, label: v }))} value={group} onChange={setGroup} />
      <Segmented label="Equipment" options={['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'other'].map((v) => ({ value: v, label: v }))} value={equipment} onChange={setEquipment} />
      <Field label="Primary muscles" value={primary} onChangeText={setPrimary} placeholder="Comma separated" />
      <Field label="Notes / instructions" value={notes} onChangeText={setNotes} multiline />
      <Button
        title="Save exercise"
        disabled={!name.trim()}
        onPress={() => {
          save({ id: uid('custom_'), name: name.trim(), group, equipment, primary: primary.split(',').map((s) => s.trim()).filter(Boolean), notes: notes.trim() || undefined });
          goBack('/exercises');
        }}
      />
    </Screen>
  );
}
