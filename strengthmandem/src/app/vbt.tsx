import { useMemo, useState } from 'react';

import { ScatterChart } from '@/components/charts';
import { Badge, EstimateTag, Expandable, Metric, MetricRow, Note, NumberField, Panel, Row, Screen, Segmented, T, Table } from '@/components/ui';
import { FAMILY_LABEL } from '@/data/exercises';
import { useUnits } from '@/hooks/useUnits';
import { sortByDate, velocityPoints, workingSets } from '@/lib/analytics';
import { daysBetween, formatDate } from '@/lib/dates';
import { predictionHalfWidth } from '@/lib/stats';
import type { LiftFamily } from '@/lib/types';
import { compareWithBaseline, loadVelocityProfile, velocityLoss } from '@/lib/vbt';
import { useStore } from '@/store';
import { color } from '@/theme';

export default function Vbt() {
  const sessions = useStore((s) => s.sessions);
  const settings = useStore((s) => s.settings);
  const updateSettings = useStore((s) => s.updateSettings);
  const u = useUnits();
  const [lift, setLift] = useState<LiftFamily>('squat');
  const [period, setPeriod] = useState<'all' | 'split'>('all');
  const mvt = settings.mvt[lift];

  const pts = useMemo(() => velocityPoints(sessions, { family: lift }), [sessions, lift]);
  const profile = loadVelocityProfile(pts, mvt);
  const recent = pts.filter((p) => daysBetween(p.date, new Date()) <= 28);
  const older = pts.filter((p) => daysBetween(p.date, new Date()) > 28);
  const pRecent = loadVelocityProfile(recent, mvt);
  const pOlder = loadVelocityProfile(older, mvt);

  const withVel = sortByDate(sessions).filter((s) => workingSets(s, { family: lift }).some((x) => x.repVelocities?.length));
  const latest = withVel[withVel.length - 1];
  const history = latest ? velocityPoints(withVel.slice(0, -1), { family: lift }) : [];
  const today = latest ? workingSets(latest, { family: lift }).filter((x) => x.repVelocities?.length) : [];

  return (
    <Screen back label="Science" title="Velocity laboratory">
      <Segmented options={(['squat', 'bench', 'deadlift'] as LiftFamily[]).map((f) => ({ value: f, label: FAMILY_LABEL[f] }))} value={lift} onChange={setLift} />
      <Note tone="limit">Video-based velocity is an estimate affected by frame rate, calibration, camera position and tracking. Device values are only as good as the device. Neither is laboratory-grade.</Note>

      <Panel label="Load-velocity profile" action={profile ? <Badge text={`${profile.quality} fit`} tone={profile.quality === 'good' ? color.success : profile.quality === 'fair' ? color.ice : color.warning} /> : undefined}>
        <Segmented options={[{ value: 'all', label: 'All data' }, { value: 'split', label: 'Last 4 wks vs earlier' }]} value={period} onChange={setPeriod} />
        <ScatterChart
          points={(period === 'all' ? pts : [...older.map((p) => ({ ...p, g: 0 })), ...recent.map((p) => ({ ...p, g: 1 }))]).map((p) => ({ x: u.fromKg(p.load), y: p.velocity, group: 'g' in p ? (p as { g: number }).g : 0 }))}
          line={profile && period === 'all' ? (x) => profile.predict(u.toKg(x)) : undefined}
          band={profile && period === 'all' ? (x) => predictionHalfWidth(profile.regression, u.toKg(x)) || 0 : undefined}
          hLine={{ y: mvt, label: `MVT ${mvt} m/s` }}
          xLabel={`Load (${u.unit})`}
          yLabel="Velocity (m/s)"
          groups={period === 'split' ? ['Earlier', 'Last 4 weeks'] : undefined}
        />
        {profile ? (
          <>
            <MetricRow>
              <Metric small label="Slope" value={(profile.regression.slope * 10).toFixed(3)} unit="m/s per 10 kg" />
              <Metric small label="R²" value={profile.regression.r2.toFixed(2)} />
              <Metric small label="Sets" value={String(profile.regression.n)} />
              <Metric small label="Load at MVT" value={profile.estimated1RM ? u.show(profile.estimated1RM) : '—'} unit={u.unit} sub={profile.estimated1RMRange ? `95%: ${u.show(profile.estimated1RMRange[0])}–${u.show(profile.estimated1RMRange[1])}` : undefined} />
            </MetricRow>
            <Row><EstimateTag kind="estimate" /><T v="small" style={{ flex: 1 }}>Shaded band: 95% prediction interval for a new set.</T></Row>
            {profile.issues.map((i) => <T key={i} v="small">{`• ${i}`}</T>)}
          </>
        ) : (
          <T v="small">{`A profile is drawn only with 3+ sets at 3+ different loads spanning at least 20% of your heaviest load, with heavier loads moving slower. You have ${pts.length} set(s) with velocity.`}</T>
        )}
        {period === 'split' && (
          <Table
            head={['', 'Sets', 'Slope', 'v @ 80% load', 'Load @ MVT']}
            rows={[
              ['Earlier', older.length, pOlder ? (pOlder.regression.slope * 10).toFixed(3) : '—', pOlder && profile ? pOlder.predict(0.8 * Math.max(...pts.map((p) => p.load))).toFixed(2) : '—', pOlder?.estimated1RM ? u.show(pOlder.estimated1RM) : '—'],
              ['Last 4 wk', recent.length, pRecent ? (pRecent.regression.slope * 10).toFixed(3) : '—', pRecent && profile ? pRecent.predict(0.8 * Math.max(...pts.map((p) => p.load))).toFixed(2) : '—', pRecent?.estimated1RM ? u.show(pRecent.estimated1RM) : '—'],
            ]}
          />
        )}
        <Expandable title="Minimum velocity threshold">
          <T v="small">The velocity of a true 1RM. Defaults are group averages from research (squat ≈ 0.30, bench ≈ 0.17, deadlift ≈ 0.15 m/s) and differ between individuals. If you have tested a 1RM with velocity, enter your own.</T>
          <NumberField label={`${FAMILY_LABEL[lift]} MVT`} unit="m/s" value={mvt} onChange={(v) => v && updateSettings({ mvt: { ...settings.mvt, [lift]: v } })} />
        </Expandable>
      </Panel>

      <Panel label="Daily performance comparison" title={latest ? `Latest session · ${formatDate(latest.date, 'long')}` : 'No session with velocity yet'}>
        {today.length ? (
          <>
            <Table
              head={['Set', `Load`, 'Mean v', 'Baseline', 'Δ %']}
              rows={today.map((s, i) => {
                const v = s.repVelocities!.reduce((a, b) => a + b, 0) / s.repVelocities!.length;
                const cmp = compareWithBaseline({ load: s.weight, velocity: Math.max(...s.repVelocities!) }, history);
                return [i + 1, u.show(s.weight), v.toFixed(2), cmp ? cmp.baseline.toFixed(2) : '—', cmp ? `${cmp.differencePercent >= 0 ? '+' : ''}${cmp.differencePercent.toFixed(0)}` : '—'];
              })}
              highlight={(r, c) => {
                if (c !== 4) return undefined;
                const s = today[r];
                const cmp = compareWithBaseline({ load: s.weight, velocity: Math.max(...s.repVelocities!) }, history);
                return cmp && Math.abs(cmp.differencePercent) >= 10 ? color.warning : undefined;
              }}
            />
            <T v="small">Baseline: your fastest-rep velocity in earlier sets within ±5% load (2+ sets needed). Differences of 10% or more are highlighted. Any adjustment to today’s training is your decision.</T>
          </>
        ) : (
          <T v="small">Record rep velocities for this lift to compare each day against your own history.</T>
        )}
      </Panel>

      <Panel label="Velocity loss" title={`Threshold ${settings.velocityLossThreshold}% (from ${settings.velocityLossMode === 'fastest' ? 'fastest' : 'first'} rep)`}>
        <Table
          head={['Date', 'Load', 'Reps', 'First v', 'Last v', 'VL %']}
          rows={withVel.slice(-6).reverse().flatMap((s) =>
            workingSets(s, { family: lift }).filter((x) => (x.repVelocities?.length ?? 0) >= 2).map((x) => [formatDate(s.date), u.show(x.weight), x.repVelocities!.length, x.repVelocities![0].toFixed(2), x.repVelocities![x.repVelocities!.length - 1].toFixed(2), velocityLoss(x.repVelocities!, settings.velocityLossMode)?.toFixed(0) ?? '—']),
          )}
          highlight={(_, c) => (c === 5 ? color.ice : undefined)}
        />
        <Row>
          <NumberField style={{ flex: 1 }} label="Threshold" unit="%" value={settings.velocityLossThreshold} onChange={(v) => v && updateSettings({ velocityLossThreshold: v })} />
          <Segmented label="Reference rep" options={[{ value: 'fastest', label: 'Fastest' }, { value: 'first', label: 'First' }]} value={settings.velocityLossMode} onChange={(velocityLossMode) => updateSettings({ velocityLossMode })} />
        </Row>
        <T v="small">Thresholds are training information, not universal prescriptions. Common research ranges are 10–20% for speed/strength emphasis and 30–40% for more volume.</T>
      </Panel>
    </Screen>
  );
}
