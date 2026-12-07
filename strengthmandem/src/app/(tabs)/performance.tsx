import { router, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { BarChart, LineChart, Legend } from '@/components/charts';
import { ExercisePicker } from '@/components/ExercisePicker';
import { Button, EstimateTag, Expandable, ListRow, Metric, MetricRow, Note, Panel, Row, Screen, Segmented, T, Table } from '@/components/ui';
import { exerciseName, FAMILY_LABEL } from '@/data/exercises';
import { useUnits } from '@/hooks/useUnits';
import { averageIntensity, currentE1RM, e1rmHistory, forecast, loadReview, sessionsPerWeek, trend, weeklyVolume, workingSets, type LiftFilter } from '@/lib/analytics';
import { daysBetween, formatDate } from '@/lib/dates';
import { mean } from '@/lib/stats';
import { dots, FORMULAS } from '@/lib/strength';
import type { LiftFamily } from '@/lib/types';
import { useStore } from '@/store';
import { color, space } from '@/theme';

const PERIODS = { '4w': 28, '12w': 84, '6m': 182, '1y': 365, all: 100000 } as const;
type Period = keyof typeof PERIODS;

export default function Performance() {
  const sessionsAll = useStore((s) => s.sessions);
  const settings = useStore((s) => s.settings);
  const profile = useStore((s) => s.profile);
  const u = useUnits();
  const [lift, setLift] = useState<LiftFamily | 'other'>('squat');
  const [exerciseId, setExerciseId] = useState<string | null>(null);
  const [period, setPeriod] = useState<Period>('12w');
  const [picker, setPicker] = useState(false);

  const filter: LiftFilter = lift === 'other' && exerciseId ? { exerciseId } : lift !== 'other' ? { family: lift } : 'all';
  const label = lift === 'other' ? (exerciseId ? exerciseName(exerciseId) : 'All exercises') : FAMILY_LABEL[lift];
  const sessions = useMemo(() => sessionsAll.filter((s) => daysBetween(s.date, new Date()) <= PERIODS[period]), [sessionsAll, period]);

  const hist = e1rmHistory(sessions, filter, settings.formula);
  const fullHist = e1rmHistory(sessionsAll, filter, settings.formula);
  const cur = currentE1RM(fullHist);
  const tested = lift !== 'other' ? profile.testedMax[lift] : exerciseId ? profile.testedMax[exerciseId] : undefined;
  const weeks = weeklyVolume(sessions, filter);
  const sets = sessions.flatMap((s) => workingSets(s, filter));
  const rpes = sets.map((s) => s.rpe).filter((x): x is number => x != null);
  const t = trend(hist.map((p) => ({ date: p.date, value: p.e1rm })));
  const fc = forecast(fullHist);
  const load = loadReview(sessionsAll);
  const intensity = averageIntensity(sessions, filter, settings.formula);
  const total = (['squat', 'bench', 'deadlift'] as LiftFamily[]).map((f) => currentE1RM(e1rmHistory(sessionsAll, { family: f }, settings.formula))?.e1rm);
  const totalKg = total.every((x) => x) ? total.reduce((s, x) => s! + x!, 0)! : null;

  return (
    <Screen label="Performance" title="Strength analytics">
      <Segmented
        options={[{ value: 'squat', label: 'Squat' }, { value: 'bench', label: 'Bench' }, { value: 'deadlift', label: 'Deadlift' }, { value: 'other', label: 'Other' }]}
        value={lift}
        onChange={(v) => { setLift(v); if (v === 'other' && !exerciseId) setPicker(true); }}
      />
      {lift === 'other' && <ListRow title={exerciseId ? exerciseName(exerciseId) : 'Choose an exercise'} subtitle="Exercise filter" onPress={() => setPicker(true)} />}
      <Segmented options={(Object.keys(PERIODS) as Period[]).map((p) => ({ value: p, label: p === 'all' ? 'All' : p }))} value={period} onChange={setPeriod} />

      <Panel label={label}>
        <MetricRow>
          <Metric label="Estimated 1RM" value={cur ? u.show(cur.e1rm, 1) : '—'} unit={u.unit} sub={cur ? `${u.show(cur.weight)} × ${cur.reps}, ${formatDate(cur.date)}` : undefined} />
          <Metric label="Actual 1RM" value={tested ? u.show(tested.kg) : '—'} unit={u.unit} sub={tested ? `Tested ${formatDate(tested.date)}` : 'Enter in Profile'} />
          <Metric label="Relative" value={cur && profile.bodyweightKg ? (cur.e1rm / profile.bodyweightKg).toFixed(2) : '—'} unit="× BW" />
        </MetricRow>
        <Row><EstimateTag kind="estimate" /><T v="small" style={{ flex: 1 }}>{`${FORMULAS[settings.formula].name}: ${FORMULAS[settings.formula].note}`}</T></Row>
        <LineChart yUnit={u.unit} series={[{ name: 'e1RM', points: hist.map((p) => ({ x: new Date(p.date).getTime(), y: u.fromKg(p.e1rm) })) }]} empty="Log this lift in two or more sessions to see progression." />
        {t ? (
          <T v="small">{`Trend: ${t.perWeek >= 0 ? '+' : ''}${u.show(t.perWeek, 2)} ${u.unit}/week (${t.percentPerWeek.toFixed(1)}%/week, R² ${t.r2.toFixed(2)}, ${t.n} sessions)`}</T>
        ) : (
          <T v="small">A trend needs 3+ sessions across 2+ weeks.</T>
        )}
      </Panel>

      <Panel label="Training volume & intensity">
        <MetricRow>
          <Metric small label="Tonnage" value={u.show(sets.reduce((s, x) => s + x.weight * x.reps, 0), 0)} unit={u.unit} />
          <Metric small label="Sets" value={String(sets.length)} />
          <Metric small label="Reps" value={String(sets.reduce((s, x) => s + x.reps, 0))} />
          <Metric small label="Avg intensity" value={intensity ? intensity.toFixed(0) : '—'} unit="% e1RM" />
          <Metric small label="Avg RPE" value={rpes.length ? mean(rpes).toFixed(1) : '—'} />
          <Metric small label="Frequency" value={sessionsPerWeek(sessionsAll).toFixed(1)} unit="/wk (all)" />
        </MetricRow>
        <BarChart highlightLast bars={weeks.map((w) => ({ label: formatDate(w.week), value: u.fromKg(w.tonnage) }))} unit={`Weekly tonnage (${u.unit})`} />
      </Panel>

      <Panel label="Performance forecast" title="4 · 8 · 12 weeks">
        {fc ? (
          <>
            <Table
              head={['Wk', 'Conservative', 'Expected', 'Optimistic']}
              rows={fc.scenarios.map((s) => [s.weeks, u.show(s.conservative), u.show(s.expected), u.show(s.optimistic)])}
              highlight={(_, c) => (c === 2 ? color.cyan : undefined)}
            />
            <T v="small">{`Statistical projection of estimated 1RM from ${fc.basis}. Conservative/optimistic = 80% prediction interval. Not a guarantee of any PR.`}</T>
            <Expandable title="Uncertainty">
              {fc.caveats.map((c) => <T key={c} v="small">{`• ${c}`}</T>)}
            </Expandable>
          </>
        ) : (
          <T v="small">A forecast needs 6+ sessions of this lift across at least 4 weeks (within the last 16 weeks).</T>
        )}
      </Panel>

      <Panel label="Training load review">
        {load ? (
          <>
            <MetricRow>
              <Metric small label="Acute : chronic" value={load.ratio.toFixed(2)} tone={load.level === 'high' ? color.danger : load.level === 'elevated' ? color.warning : undefined} />
              <Metric small label="Status" value={load.level} />
            </MetricRow>
            {load.reasons.map((r) => <T key={r} v="small">{r}</T>)}
            {(load.level === 'elevated' || load.level === 'high') && <Note tone="warning">Consider reviewing your training load for the coming days.</Note>}
            <T v="small">{`Based on ${load.measure}. A description of load, not a measurement of physiological fatigue or a medical assessment.`}</T>
          </>
        ) : (
          <T v="small">Needs at least 3 weeks of logged sessions.</T>
        )}
      </Panel>

      {totalKg && profile.bodyweightKg && profile.sex && (
        <Panel label="Relative strength (estimated total)">
          <MetricRow>
            <Metric small label="Total" value={u.show(totalKg, 0)} unit={u.unit} />
            <Metric small label="DOTS" value={dots(totalKg, profile.bodyweightKg, profile.sex).toFixed(1)} />
          </MetricRow>
          <EstimateTag kind="estimate" />
        </Panel>
      )}

      <View style={{ gap: space.sm }}>
        <Legend items={[{ label: 'Estimated values use your saved sets only', color: color.ice }]} />
      </View>
      <Panel label="More">
        <ListRow icon="target" title="Velocity-based training" onPress={() => router.push('/vbt')} />
        <ListRow icon="flask" title="Training experiments" onPress={() => router.push('/experiments')} />
        <ListRow icon="heart" title="Recovery & nutrition" onPress={() => router.push('/recovery')} />
        <ListRow icon="book" title="Training program" onPress={() => router.push('/program')} />
        <ListRow icon="share" title="Generate a report" onPress={() => router.push('/report' as Href)} />
      </Panel>
      <Button variant="secondary" title="Log session" icon="plus" onPress={() => router.push('/session/new')} />
      <ExercisePicker visible={picker} onClose={() => setPicker(false)} onPick={(id) => { setExerciseId(id); setLift('other'); }} />
    </Screen>
  );
}
