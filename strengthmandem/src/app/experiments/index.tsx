import { router, type Href } from 'expo-router';

import { Badge, Button, EmptyState, ListRow, Note, Panel, Screen, T } from '@/components/ui';
import { exerciseName } from '@/data/exercises';
import { formatDate } from '@/lib/dates';
import { useStore } from '@/store';
import { color } from '@/theme';

const IDEAS = [
  'Conventional vs sumo deadlift',
  'Paused vs touch-and-go bench',
  'Narrow vs wide squat stance',
  'Close vs competition grip bench',
  '3×5 vs 5×3 at similar load',
  '2 min vs 4 min rest',
];

export default function Experiments() {
  const experiments = useStore((s) => s.experiments);
  const sessions = useStore((s) => s.sessions);
  return (
    <Screen back label="Science" title="Training experiment lab" right={<Button small title="New" icon="plus" onPress={() => router.push('/experiments/new')} />}>
      <T v="body">Test a question on your own training: two conditions, the same metric, sessions tagged to each.</T>
      {experiments.length ? (
        <Panel>
          {[...experiments].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((e) => {
            const n = sessions.filter((s) => s.experimentId === e.id).length;
            return (
              <ListRow key={e.id} icon="flask" title={e.question} subtitle={`${exerciseName(e.exerciseId)} · ${n} sessions · started ${formatDate(e.createdAt)}`} right={<Badge text={e.status} tone={e.status === 'running' ? color.cyan : color.textMuted} />} onPress={() => router.push(`/experiments/${e.id}` as Href)} />
            );
          })}
        </Panel>
      ) : (
        <EmptyState icon="flask" title="No experiments yet" body="Start with a question you actually want answered." action={<Button title="Design an experiment" onPress={() => router.push('/experiments/new')} />} />
      )}
      <Panel label="Example questions">
        {IDEAS.map((i) => <ListRow key={i} title={i} onPress={() => router.push(`/experiments/new?q=${encodeURIComponent(i)}` as Href)} />)}
      </Panel>
      <Note tone="limit">Single-athlete experiments show what happened in your sessions. They cannot prove cause and effect, but they are much better evidence than impressions.</Note>
    </Screen>
  );
}
