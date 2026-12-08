import { router, useLocalSearchParams, type Href } from 'expo-router';
import { goBack } from '@/components/nav';

import { LineChart } from '@/components/charts';
import { Badge, Button, EmptyState, ListRow, Metric, MetricRow, Note, Panel, Row, Screen, T } from '@/components/ui';
import { exerciseName, getExercise } from '@/data/exercises';
import { useUnits } from '@/hooks/useUnits';
import { currentE1RM, e1rmHistory } from '@/lib/analytics';
import { confirmMsg } from '@/services/dialog';
import { useStore } from '@/store';
import { color } from '@/theme';

export default function ExerciseDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  useStore((s) => s.customExercises);
  const sessions = useStore((s) => s.sessions);
  const formula = useStore((s) => s.settings.formula);
  const deleteCustom = useStore((s) => s.deleteCustomExercise);
  const u = useUnits();
  const e = getExercise(id);
  if (!e) return <Screen back title="Exercise"><EmptyState icon="book" title="Not found" body="This exercise does not exist." /></Screen>;
  const hist = e1rmHistory(sessions, { exerciseId: e.id }, formula);
  const cur = currentE1RM(hist);
  return (
    <Screen back label={`${e.group} · ${e.pattern.replace('-', ' ')}`} title={e.name}>
      <Row wrap>
        <Badge text={e.category} />
        <Badge text={e.equipment} tone={color.titanium} />
        <Badge text={['', 'Beginner', 'Intermediate', 'Advanced'][e.difficulty]} tone={color.ice} />
        {e.videoSupported && <Badge text="Video analysis" tone={color.success} />}
      </Row>
      <Panel label="Demonstration">
        <T v="small">No demonstration media is bundled yet. Record your own set and keep it as a reference in Analyze.</T>
        {e.videoSupported && <Button small variant="secondary" icon="video" title="Analyze this exercise" onPress={() => router.push('/video/new')} />}
      </Panel>
      <Panel label="Target muscles">
        <T v="body"><T v="heading">Primary: </T>{e.primary.join(', ') || '—'}</T>
        {e.secondary.length > 0 && <T v="body"><T v="heading">Secondary: </T>{e.secondary.join(', ')}</T>}
      </Panel>
      {e.instructions.length > 0 && (
        <Panel label="Instructions">
          {e.instructions.map((s, i) => <T key={i} v="body">{`${i + 1}. ${s}`}</T>)}
        </Panel>
      )}
      {e.mechanics ? <Panel label="Movement mechanics"><T v="body">{e.mechanics}</T></Panel> : null}
      {e.errors.length > 0 && (
        <Panel label="Common technical errors">
          {e.errors.map((s) => <T key={s} v="body">{`• ${s}`}</T>)}
        </Panel>
      )}
      {e.applications ? <Panel label="Training applications"><T v="body">{e.applications}</T></Panel> : null}
      {e.variations.length > 0 && (
        <Panel label="Variations">
          {e.variations.map((v) => <ListRow key={v} title={exerciseName(v)} onPress={() => router.push(`/exercises/${v}` as Href)} />)}
        </Panel>
      )}
      <Panel label="Your history">
        <MetricRow>
          <Metric small label="Sessions" value={String(hist.length)} />
          <Metric small label="Est. 1RM" value={cur ? u.show(cur.e1rm) : '—'} unit={u.unit} />
        </MetricRow>
        <LineChart height={140} yUnit={u.unit} series={[{ name: 'e1RM', points: hist.map((p) => ({ x: new Date(p.date).getTime(), y: u.fromKg(p.e1rm) })) }]} empty="Log this exercise to build its history." />
      </Panel>
      <Note tone="limit">General coaching information, not an individual prescription or medical advice.</Note>
      {e.custom && <Button variant="danger" title="Delete custom exercise" onPress={() => confirmMsg('Delete exercise?', 'Logged sets keep their data but will show as unknown exercise.', () => { deleteCustom(e.id); goBack('/exercises'); })} />}
    </Screen>
  );
}
