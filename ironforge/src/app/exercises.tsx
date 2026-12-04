import { useState } from 'react';

import { CATS, catColor, ExerciseEditor, filterExercises, MUSCLES, useExercises } from '@/components/ExercisePicker';
import { Btn, Chips, Empty, Field, go, List, Row, Screen, T } from '@/components/ui';
import { fmt } from '@/engine';
import { useData, useUnit } from '@/store';
import { c } from '@/theme';

export default function Exercises() {
  const d = useData();
  const u = useUnit();
  const all = useExercises();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const [make, setMake] = useState(false);
  const list = filterExercises(all, q, cat);
  return (
    <Screen title="Exercise library" sub={`${all.length} movements. Squat, bench and deadlift variations keep their own records.`} narrow tint={c.orange} right={<Btn small title="New" icon="plus" onPress={() => setMake(true)} />}>
      <Field value={q} onChange={setQ} placeholder="Search name or muscle" />
      <Chips wrap={false} options={CATS} value={cat} onChange={setCat} />
      {list.length ? (
        <List>{list.map((x, i) => { const best = d.records.byExercise[x.id]; return <Row key={x.id} icon={x.category === 'accessory' ? 'train' : x.category} color={catColor(x)} title={x.name} sub={x.muscles.map((m) => MUSCLES[m]).join(', ')} right={best ? <T k="num" size={18}>{fmt(best.set.kg, u, false)}</T> : undefined} onPress={() => go(`/exercise/${x.id}`)} last={i === list.length - 1} />; })}</List>
      ) : <Empty icon="search" title="Nothing matches" text="Try another word, or add it as your own exercise." action="New exercise" onPress={() => setMake(true)} />}
      {make ? <ExerciseEditor open onClose={() => setMake(false)} initial={q} /> : null}
    </Screen>
  );
}
