import { router, useLocalSearchParams, type Href } from 'expo-router';

import { LineChart } from '@/components/charts';
import { Button, EmptyState, EstimateTag, ListRow, Metric, MetricRow, Panel, Row, Screen, T, Table } from '@/components/ui';
import { FAMILY_LABEL, getExercise } from '@/data/exercises';
import { useUnits } from '@/hooks/useUnits';
import { currentE1RM, e1rmHistory, trend, velocityPoints } from '@/lib/analytics';
import { formatDate } from '@/lib/dates';
import { estimate1RM, FORMULAS, type OneRmFormula } from '@/lib/strength';
import type { LiftFamily } from '@/lib/types';
import { loadVelocityProfile } from '@/lib/vbt';
import { useStore } from '@/store';
import { color } from '@/theme';

export default function LiftDetail() {
  const { family } = useLocalSearchParams<{ family: LiftFamily }>();
  const sessions = useStore((s) => s.sessions);
  const analyses = useStore((s) => s.analyses);
  const settings = useStore((s) => s.settings);
  const tested = useStore((s) => s.profile.testedMax[family]);
  const u = useUnits();
  if (!FAMILY_LABEL[family]) return <Screen back title="Lift"><EmptyState icon="target" title="Unknown lift" body="" /></Screen>;
  const hist = e1rmHistory(sessions, { family }, settings.formula);
  const cur = currentE1RM(hist);
  const t = trend(hist.map((p) => ({ date: p.date, value: p.e1rm })));
  const lv = loadVelocityProfile(velocityPoints(sessions, { family }), settings.mvt[family]);
  const vids = analyses.filter((a) => getExercise(a.exerciseId)?.family === family);
  const formulas = Object.keys(FORMULAS) as OneRmFormula[];
  return (
    <Screen back label="Main lift" title={FAMILY_LABEL[family]}>
      <Panel>
        <MetricRow>
          <Metric label="Estimated 1RM" value={cur ? u.show(cur.e1rm) : '—'} unit={u.unit} />
          <Metric label="Actual 1RM" value={tested ? u.show(tested.kg) : '—'} unit={u.unit} sub={tested ? formatDate(tested.date) : 'Not entered'} />
          <Metric label="Trend" value={t ? `${t.perWeek >= 0 ? '+' : ''}${u.show(t.perWeek, 2)}` : '—'} unit={`${u.unit}/wk`} />
        </MetricRow>
        <LineChart yUnit={u.unit} series={[{ name: 'e1RM', points: hist.map((p) => ({ x: new Date(p.date).getTime(), y: u.fromKg(p.e1rm) })) }, ...(tested ? [{ name: 'Tested', points: [{ x: new Date(tested.date).getTime(), y: u.fromKg(tested.kg) }], color: color.success }] : [])]} empty="Log competition-style sets of this lift to see progression." />
        <Row><EstimateTag kind="estimate" /><T v="small" style={{ flex: 1 }}>Best set per session, competition variation only.</T></Row>
      </Panel>
      {cur && (
        <Panel label="Formula comparison (current best set)">
          <Table head={['', 'Formula', `1RM ${u.unit}`]} rows={formulas.map((f, i) => [i + 1, FORMULAS[f].name, u.show(estimate1RM(cur.weight, cur.reps, f))])} highlight={(r) => (formulas[r] === settings.formula ? color.cyan : undefined)} />
          <T v="small">{`From ${u.show(cur.weight)} ${u.unit} × ${cur.reps}. Formulas diverge as reps increase.`}</T>
        </Panel>
      )}
      <Panel label="History">
        <Table head={['', 'Date', 'Set', 'e1RM']} rows={[...hist].reverse().slice(0, 12).map((p, i) => [i + 1, formatDate(p.date), `${u.show(p.weight)} × ${p.reps}`, u.show(p.e1rm)])} />
      </Panel>
      <Panel label="Load-velocity" onPress={() => router.push('/vbt')}>
        <T v="small">{lv ? `Profile from ${lv.regression.n} sets, R² ${lv.regression.r2.toFixed(2)}${lv.estimated1RM ? `; load at MVT ${u.w(lv.estimated1RM)}` : ''}.` : 'Not enough velocity data yet.'}</T>
      </Panel>
      <Panel label="Video analyses">
        {vids.length ? vids.slice(-4).reverse().map((a) => <ListRow key={a.id} icon="video" title={formatDate(a.createdAt, 'long')} subtitle={`${a.reps.length} reps${a.weightKg ? ` · ${u.w(a.weightKg)}` : ''}`} onPress={() => router.push(`/video/${a.id}` as Href)} />) : <T v="small">None yet.</T>}
      </Panel>
      <Button variant="secondary" icon="plus" title="Log session" onPress={() => router.push('/session/new')} />
    </Screen>
  );
}
