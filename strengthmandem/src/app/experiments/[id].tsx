import { router, useLocalSearchParams, type Href } from 'expo-router';
import { goBack } from '@/components/nav';

import { ScatterChart } from '@/components/charts';
import { Badge, Button, EmptyState, Field, ListRow, Metric, MetricRow, Note, Panel, Row, Screen, T, Table } from '@/components/ui';
import { exerciseName } from '@/data/exercises';
import { formatDate } from '@/lib/dates';
import { experimentReport, METRIC_LABEL, sessionMetric } from '@/lib/experiments';
import { confirmMsg } from '@/services/dialog';
import { useStore } from '@/store';
import { color } from '@/theme';

export default function ExperimentDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const exp = useStore((s) => s.experiments.find((e) => e.id === id));
  const sessions = useStore((s) => s.sessions);
  const formula = useStore((s) => s.settings.formula);
  const save = useStore((s) => s.saveExperiment);
  const remove = useStore((s) => s.deleteExperiment);
  if (!exp) return <Screen back title="Experiment"><EmptyState icon="flask" title="Not found" body="This experiment was deleted." /></Screen>;
  const report = experimentReport(exp, sessions, formula);
  const meta = METRIC_LABEL[exp.metric];
  const tagged = sessions.filter((s) => s.experimentId === exp.id).sort((a, b) => a.date.localeCompare(b.date));
  const t0 = tagged[0] ? new Date(tagged[0].date).getTime() : 0;
  const c = report.comparison;
  return (
    <Screen back label={`Experiment · ${exerciseName(exp.exerciseId)}`} title={exp.question} right={<Badge text={exp.status} tone={exp.status === 'running' ? color.cyan : color.textMuted} />}>
      <Panel label="Design">
        <Table head={['', 'Condition', 'Sessions']} rows={[['A', exp.conditionA, report.a.length], ['B', exp.conditionB, report.b.length]]} />
        <T v="small">{`Metric: ${meta.label}${meta.unit ? ` (${meta.unit})` : ''}. Kept the same: ${exp.controlled || '—'}`}</T>
        <Button small variant="secondary" icon="plus" title="Log a session for this experiment" onPress={() => router.push('/session/new')} />
        <T v="small">Tag the session to this experiment and choose its condition at the bottom of the logging screen.</T>
      </Panel>

      <Panel label="Results">
        <ScatterChart
          points={tagged.map((s) => ({ s, v: sessionMetric(s, exp, formula) })).filter((x) => x.v != null).map(({ s, v }) => ({ x: Math.round((new Date(s.date).getTime() - t0) / 86400000), y: v!, group: s.experimentCondition === 'B' ? 1 : 0 }))}
          xLabel="Day"
          yLabel={meta.label}
          groups={['A', 'B']}
        />
        {report.sufficient ? (
          <>
            <MetricRow>
              <Metric small label={`Mean A`} value={c.a.mean.toFixed(2)} sub={`SD ${Number.isFinite(c.a.sd) ? c.a.sd.toFixed(2) : '—'}, n ${c.a.n}`} />
              <Metric small label={`Mean B`} value={c.b.mean.toFixed(2)} sub={`SD ${Number.isFinite(c.b.sd) ? c.b.sd.toFixed(2) : '—'}, n ${c.b.n}`} />
              <Metric small label="B − A" value={signed(c.difference, 2)} sub={c.ci ? `95% CI ${c.ci[0].toFixed(2)} to ${c.ci[1].toFixed(2)}` : 'CI needs variation in both groups'} />
              <Metric small label="Effect size (g)" value={c.hedgesG != null ? c.hedgesG.toFixed(2) : '—'} sub={report.effect} />
            </MetricRow>
            <T v="body">{report.summary}</T>
          </>
        ) : (
          <T v="small">{report.summary}</T>
        )}
      </Panel>

      <Panel label="Limitations">
        {report.limitations.map((l) => <T key={l} v="small">{`• ${l}`}</T>)}
      </Panel>

      <Panel label="Sessions">
        {tagged.length ? tagged.map((s) => (
          <ListRow key={s.id} title={`${s.experimentCondition} · ${formatDate(s.date, 'long')}`} subtitle={(() => { const v = sessionMetric(s, exp, formula); return v != null ? `${meta.label}: ${v.toFixed(2)}` : `No ${exerciseName(exp.exerciseId)} sets`; })()} onPress={() => router.push(`/session/${s.id}` as Href)} />
        )) : <T v="small">No tagged sessions yet.</T>}
      </Panel>

      <Panel label="Conclusion">
        <Field label="Your conclusion" value={exp.conclusion ?? ''} onChangeText={(conclusion) => save({ ...exp, conclusion })} multiline placeholder="What did you learn? What will you test next?" />
        <Row>
          <Button style={{ flex: 1 }} variant="secondary" title={exp.status === 'running' ? 'Close experiment' : 'Reopen'} onPress={() => save({ ...exp, status: exp.status === 'running' ? 'closed' : 'running' })} />
          <Button style={{ flex: 1 }} variant="secondary" icon="share" title="Report" onPress={() => router.push(`/report?experiment=${exp.id}` as Href)} />
        </Row>
      </Panel>
      <Note tone="limit">An observed difference is not proof that the change caused it.</Note>
      <Button variant="danger" title="Delete experiment" onPress={() => confirmMsg('Delete experiment?', 'Sessions are kept but untagged.', () => { remove(exp.id); goBack('/experiments'); })} />
    </Screen>
  );
}

/** Signed number without a negative zero ("-0.00"). */
function signed(v: number, d: number): string {
  const r = Number(v.toFixed(d));
  return r === 0 ? (0).toFixed(d) : `${r > 0 ? '+' : ''}${r.toFixed(d)}`;
}
