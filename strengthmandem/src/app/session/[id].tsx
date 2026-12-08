import { router, useLocalSearchParams, type Href } from 'expo-router';
import { goBack } from '@/components/nav';
import { Alert, Platform, View } from 'react-native';

import { Button, EmptyState, EstimateTag, Metric, MetricRow, Note, Panel, Row, Screen, T, Table } from '@/components/ui';
import { exerciseName } from '@/data/exercises';
import { useUnits } from '@/hooks/useUnits';
import { workingSets } from '@/lib/analytics';
import { formatDate } from '@/lib/dates';
import { estimate1RM, MAX_RELIABLE_REPS, round } from '@/lib/strength';
import { velocityLoss } from '@/lib/vbt';
import { useStore } from '@/store';
import { color } from '@/theme';

export default function SessionDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const session = useStore((s) => s.sessions.find((x) => x.id === id));
  const formula = useStore((s) => s.settings.formula);
  const experiment = useStore((s) => s.experiments.find((e) => e.id === session?.experimentId));
  const remove = useStore((s) => s.deleteSession);
  const u = useUnits();

  if (!session) return <Screen back title="Session"><EmptyState icon="flag" title="Session not found" body="It may have been deleted." /></Screen>;

  const sets = workingSets(session);
  const ton = sets.reduce((t, s) => t + s.weight * s.reps, 0);
  const onDelete = () => {
    const go = () => {
      remove(session.id);
      goBack('/');
    };
    if (Platform.OS === 'web') {
      if (window.confirm('Delete this session? This cannot be undone.')) go();
    } else Alert.alert('Delete session?', 'This cannot be undone.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: go }]);
  };

  return (
    <Screen back label={formatDate(session.date, 'long')} title={session.title} right={<Button small variant="secondary" title="Edit" onPress={() => router.push(`/session/new?id=${session.id}` as Href)} />}>
      <Panel>
        <MetricRow>
          <Metric label="Tonnage" value={u.show(ton, 0)} unit={u.unit} small />
          <Metric label="Sets" value={String(sets.length)} small />
          <Metric label="Reps" value={String(sets.reduce((t, s) => t + s.reps, 0))} small />
          <Metric label="Session RPE" value={session.sessionRpe ? String(session.sessionRpe) : '—'} small />
          <Metric label="Duration" value={session.durationMin ? String(session.durationMin) : '—'} unit="min" small />
        </MetricRow>
        {experiment && <Note title="Experiment">{`${experiment.question} — condition ${session.experimentCondition}: ${session.experimentCondition === 'A' ? experiment.conditionA : experiment.conditionB}`}</Note>}
      </Panel>
      {session.exercises.map((e) => (
        <Panel key={e.id} title={exerciseName(e.exerciseId)}>
          <Table
            head={['Set', `Load ${u.unit}`, 'Reps', 'RPE', 'e1RM', 'v (m/s)', 'VL %']}
            rows={e.sets.map((s, i) => [
              s.warmup ? 'W' : String(i + 1),
              u.show(s.weight),
              s.reps,
              s.rpe ?? '—',
              !s.warmup && s.reps <= MAX_RELIABLE_REPS ? u.show(estimate1RM(s.weight, s.reps, formula)) : '—',
              s.repVelocities?.length ? `${round(Math.max(...s.repVelocities), 2)}` : '—',
              s.repVelocities ? (velocityLoss(s.repVelocities)?.toFixed(0) ?? '—') : '—',
            ])}
            highlight={(r, c) => (e.sets[r].warmup ? color.textMuted : c === 4 ? color.ice : undefined)}
          />
          <Row>
            <EstimateTag kind="estimate" />
            <T v="small" style={{ flex: 1 }}>{`e1RM by ${formula}; v = fastest rep`}</T>
          </Row>
        </Panel>
      ))}
      {session.notes ? <Panel label="Notes"><T v="body">{session.notes}</T></Panel> : null}
      <View style={{ gap: 8 }}>
        <Button variant="danger" title="Delete session" icon="trash" onPress={onDelete} />
      </View>
    </Screen>
  );
}
