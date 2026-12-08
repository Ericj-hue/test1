import { useState } from 'react';
import { View } from 'react-native';

import { Chips, EstimateTag, Field, Metric, MetricRow, Note, NumberField, Panel, Row, Screen, Segmented, T, Table } from '@/components/ui';
import { useUnits } from '@/hooks/useUnits';
import { trend } from '@/lib/analytics';
import { mean } from '@/lib/stats';
import {
  DEFAULT_PLATES_LB,
  dots,
  estimate1RM,
  estimate1RMFromRpe,
  estimateReliability,
  FORMULAS,
  ipfGl,
  percentTable,
  plateLoadout,
  RPE_MAX_REPS,
  RPE_VALUES,
  rpePercent,
  trainingMax,
  warmupSets,
  wilks,
  type GlEvent,
  type OneRmFormula,
  type Sex,
} from '@/lib/strength';
import { gravityPower, loadVelocityProfile, meanVelocity, velocityLoss } from '@/lib/vbt';
import { useStore } from '@/store';
import { color, space } from '@/theme';

const CALCS = [
  ['1rm', '1RM'], ['rpe', 'RPE'], ['rir', 'RIR'], ['pct', 'Percentages'], ['plates', 'Plates'], ['warmup', 'Warm-up'],
  ['volume', 'Volume'], ['tonnage', 'Tonnage'], ['vl', 'Velocity loss'], ['lv', 'Load-velocity'], ['power', 'Power'],
  ['dots', 'DOTS'], ['wilks', 'Wilks'], ['gl', 'IPF GL'], ['bw', 'Bodyweight trend'], ['tm', 'Training max'],
] as const;
type Calc = (typeof CALCS)[number][0];

export default function Calculators() {
  const [calc, setCalc] = useState<Calc>('1rm');
  return (
    <Screen back label="Science" title="Scientific calculators">
      <Chips options={CALCS.map(([value, label]) => ({ value, label }))} selected={[calc]} onToggle={(v) => setCalc(v as Calc)} />
      {calc === '1rm' && <OneRm />}
      {calc === 'rpe' && <Rpe />}
      {calc === 'rir' && <Rir />}
      {calc === 'pct' && <Percentages />}
      {calc === 'plates' && <Plates />}
      {calc === 'warmup' && <Warmup />}
      {calc === 'volume' && <Volume tonnage={false} />}
      {calc === 'tonnage' && <Volume tonnage />}
      {calc === 'vl' && <VelocityLossCalc />}
      {calc === 'lv' && <LoadVelocity />}
      {calc === 'power' && <Power />}
      {(calc === 'dots' || calc === 'wilks' || calc === 'gl') && <Scores kind={calc} />}
      {calc === 'bw' && <BodyweightTrend />}
      {calc === 'tm' && <TrainingMax />}
    </Screen>
  );
}

function Formula({ children }: { children: string }) {
  return <T v="mono" style={{ color: color.ice }}>{children}</T>;
}

function OneRm() {
  const u = useUnits();
  const [w, setW] = useState<number | undefined>(100);
  const [r, setR] = useState<number | undefined>(5);
  const rel = r ? estimateReliability(r) : null;
  return (
    <Panel label="1RM calculator">
      <Row>
        <NumberField style={{ flex: 1 }} label="Weight" unit={u.unit} value={w} onChange={setW} />
        <NumberField style={{ flex: 1 }} label="Reps" value={r} onChange={setR} />
      </Row>
      {w && r ? (
        <>
          <Table head={['', 'Formula', `1RM ${u.unit}`]} rows={(Object.keys(FORMULAS) as OneRmFormula[]).map((f, i) => [i + 1, FORMULAS[f].name, r > 12 ? '—' : estimate1RM(w, r, f).toFixed(1)])} />
          <Row><EstimateTag kind="estimate" /><T v="small" style={{ flex: 1 }}>{`Reliability at ${r} reps: ${rel}. ${r > 12 ? 'Above 12 reps no estimate is shown.' : ''}`}</T></Row>
          {(Object.keys(FORMULAS) as OneRmFormula[]).map((f) => (
            <View key={f} style={{ gap: 2 }}>
              <Formula>{FORMULAS[f].expression}</Formula>
              <T v="small">{FORMULAS[f].note}</T>
            </View>
          ))}
          <T v="small">Formulas disagree more as reps increase. Choose your default formula in Settings.</T>
        </>
      ) : null}
    </Panel>
  );
}

function Rpe() {
  const u = useUnits();
  const [w, setW] = useState<number | undefined>(150);
  const [r, setR] = useState<number | undefined>(3);
  const [rpe, setRpe] = useState<number | undefined>(8);
  const e = w && r && rpe ? estimate1RMFromRpe(w, r, rpe) : null;
  return (
    <Panel label="RPE calculator & reference chart">
      <Row>
        <NumberField style={{ flex: 1 }} label="Weight" unit={u.unit} value={w} onChange={setW} />
        <NumberField style={{ flex: 1 }} label="Reps" value={r} onChange={setR} />
        <NumberField style={{ flex: 1 }} label="RPE" value={rpe} onChange={setRpe} />
      </Row>
      <MetricRow>
        <Metric label="Estimated 1RM" value={e ? e.toFixed(1) : '—'} unit={u.unit} sub={e ? `${rpePercent(r!, rpe!)}% of 1RM` : 'Reps 1–10, RPE 6.5–10'} />
      </MetricRow>
      <Table
        head={['Reps', ...RPE_VALUES.map(String)]}
        rows={Array.from({ length: RPE_MAX_REPS }, (_, i) => [i + 1, ...RPE_VALUES.map((v) => rpePercent(i + 1, v)?.toFixed(1) ?? '—')])}
        highlight={(row, col) => (r === row + 1 && rpe === RPE_VALUES[col - 1] ? color.cyan : undefined)}
      />
      <T v="small">% of 1RM. RTS-style reference chart; individual athletes differ, especially at higher reps.</T>
    </Panel>
  );
}

function Rir() {
  return (
    <Panel label="RIR reference">
      <Table
        head={['RPE', 'RIR', 'Description']}
        rows={[
          [10, 0, 'Maximal: no more reps possible'],
          [9.5, '0–1', 'Maybe one more rep, or a bit more load'],
          [9, 1, 'One rep left'],
          [8.5, '1–2', 'One, maybe two reps left'],
          [8, 2, 'Two reps left'],
          [7.5, '2–3', 'Two or three reps left'],
          [7, 3, 'Three reps left; fast bar'],
          ['≤6', '4+', 'Light to moderate effort'],
        ]}
      />
      <Formula>RIR = 10 − RPE</Formula>
      <T v="small">Self-rated effort is less accurate far from failure and with less experience.</T>
    </Panel>
  );
}

function Percentages() {
  const u = useUnits();
  const [max, setMax] = useState<number | undefined>(200);
  const [inc, setInc] = useState<number | undefined>(u.unit === 'kg' ? 2.5 : 5);
  return (
    <Panel label="Percentage calculator">
      <Row>
        <NumberField style={{ flex: 1 }} label="1RM" unit={u.unit} value={max} onChange={setMax} />
        <NumberField style={{ flex: 1 }} label="Round to" unit={u.unit} value={inc} onChange={setInc} />
      </Row>
      {max ? <Table head={['%', `Load ${u.unit}`]} rows={percentTable(max, inc ?? 0, 40, 100, 5).map((r) => [r.percent, r.weight])} /> : null}
    </Panel>
  );
}

function Plates() {
  const settings = useStore((s) => s.settings);
  const u = useUnits();
  const kg = u.unit === 'kg';
  const [target, setTarget] = useState<number | undefined>(kg ? 140 : 315);
  const [bar, setBar] = useState<number | undefined>(kg ? settings.barKg : 45);
  const [collars, setCollars] = useState<number | undefined>(0);
  const plates = kg ? settings.plates : DEFAULT_PLATES_LB;
  const r = target && bar != null ? plateLoadout(target, bar, plates, collars ?? 0) : null;
  return (
    <Panel label="Plate calculator">
      <Row>
        <NumberField style={{ flex: 1 }} label="Target" unit={u.unit} value={target} onChange={setTarget} />
        <NumberField style={{ flex: 1 }} label="Bar" unit={u.unit} value={bar} onChange={setBar} />
        <NumberField style={{ flex: 1 }} label="Collars" unit={u.unit} value={collars} onChange={setCollars} />
      </Row>
      {r && (
        <>
          <T v="heading">{r.perSide.length ? `Per side: ${r.perSide.join(' + ')}` : 'Empty bar'}</T>
          <Row gap={3} style={{ alignItems: 'center', height: 90 }}>
            <View style={{ width: 40, height: 8, backgroundColor: color.titanium }} />
            {r.perSide.map((p, i) => (
              <View key={i} style={{ width: 12, height: 30 + Math.min(60, p * (kg ? 2.4 : 1.2)), borderRadius: 2, backgroundColor: [color.blue, color.cyan, color.violet, color.titanium][i % 4] }} />
            ))}
            <View style={{ flex: 1, height: 8, backgroundColor: color.titanium, opacity: 0.6 }} />
          </Row>
          <T v="small">{`Loaded ${r.loaded} ${u.unit}${r.remainder ? ` — ${r.remainder} ${u.unit} short of target with the available plates` : ''}`}</T>
          {kg && <T v="small">Edit the bar and your plate inventory in Settings.</T>}
        </>
      )}
    </Panel>
  );
}

function Warmup() {
  const settings = useStore((s) => s.settings);
  const u = useUnits();
  const [work, setWork] = useState<number | undefined>(u.unit === 'kg' ? 180 : 405);
  const bar = u.unit === 'kg' ? settings.barKg : 45;
  return (
    <Panel label="Warm-up calculator">
      <NumberField label="Working weight" unit={u.unit} value={work} onChange={setWork} />
      {work ? <Table head={['Set', `Load ${u.unit}`, 'Reps', '%']} rows={warmupSets(work, bar, u.unit === 'kg' ? 2.5 : 5).map((s, i) => [i + 1, s.weight, s.reps, s.percent])} /> : null}
      <T v="small">A conventional ramp (bar, ~40/60/75/85/92%). Adjust to how you feel; it is not a prescription.</T>
    </Panel>
  );
}

function Volume({ tonnage }: { tonnage: boolean }) {
  const u = useUnits();
  const [sets, setSets] = useState<number | undefined>(5);
  const [reps, setReps] = useState<number | undefined>(5);
  const [w, setW] = useState<number | undefined>(100);
  return (
    <Panel label={tonnage ? 'Tonnage calculator' : 'Training volume calculator'}>
      <Row>
        <NumberField style={{ flex: 1 }} label="Sets" value={sets} onChange={setSets} />
        <NumberField style={{ flex: 1 }} label="Reps" value={reps} onChange={setReps} />
        {tonnage && <NumberField style={{ flex: 1 }} label="Weight" unit={u.unit} value={w} onChange={setW} />}
      </Row>
      <MetricRow>
        <Metric label="Total reps" value={sets && reps ? String(sets * reps) : '—'} />
        {tonnage && <Metric label="Tonnage" value={sets && reps && w ? String(sets * reps * w) : '—'} unit={u.unit} />}
      </MetricRow>
      <Formula>{tonnage ? 'Tonnage = Σ sets × reps × weight' : 'Volume = sets × reps'}</Formula>
    </Panel>
  );
}

function parseList(t: string) {
  return t.split(/[,\s]+/).map(parseFloat).filter((x) => x > 0);
}

function VelocityLossCalc() {
  const [t, setT] = useState('0.55, 0.52, 0.47, 0.43, 0.38');
  const v = parseList(t);
  const f = velocityLoss(v, 'fastest');
  const first = velocityLoss(v, 'first');
  return (
    <Panel label="Velocity-loss calculator">
      <Field label="Rep velocities (m/s)" value={t} onChangeText={setT} />
      <MetricRow>
        <Metric label="From fastest" value={f != null ? f.toFixed(1) : '—'} unit="%" />
        <Metric label="From first" value={first != null ? first.toFixed(1) : '—'} unit="%" />
      </MetricRow>
      <Formula>VL = (v_ref − v_last) / v_ref × 100</Formula>
    </Panel>
  );
}

function LoadVelocity() {
  const settings = useStore((s) => s.settings);
  const [t, setT] = useState('60:1.00, 100:0.72, 140:0.45, 160:0.33');
  const [mvt, setMvt] = useState<number | undefined>(settings.mvt.squat);
  const pts = t.split(',').map((p) => p.split(':').map((x) => parseFloat(x))).filter((p) => p.length === 2 && p[0] > 0 && p[1] > 0).map(([load, velocity]) => ({ load, velocity }));
  const prof = loadVelocityProfile(pts, mvt ?? 0.3);
  return (
    <Panel label="Load-velocity calculator">
      <Field label="Load:velocity pairs" value={t} onChangeText={setT} hint="e.g. 100:0.72, 140:0.45" />
      <NumberField label="Minimum velocity threshold" unit="m/s" value={mvt} onChange={setMvt} />
      {prof ? (
        <MetricRow>
          <Metric small label="Slope" value={prof.regression.slope.toFixed(4)} unit="m/s per unit" />
          <Metric small label="R²" value={prof.regression.r2.toFixed(3)} />
          <Metric small label="Load at MVT" value={prof.estimated1RM ? prof.estimated1RM.toFixed(1) : '—'} />
        </MetricRow>
      ) : (
        <T v="small">Needs 3+ distinct loads spanning 20% or more, with velocity falling as load rises.</T>
      )}
      <Formula>v = a + b·load ; 1RM ≈ (MVT − a) / b</Formula>
    </Panel>
  );
}

function Power() {
  const u = useUnits();
  const [m, setM] = useState<number | undefined>(100);
  const [d, setD] = useState<number | undefined>(60);
  const [t, setT] = useState<number | undefined>(0.8);
  const v = d && t ? meanVelocity(d / 100, t) : null;
  const p = m && v ? gravityPower(u.toKg(m), v) : null;
  return (
    <Panel label="Power estimation">
      <Row>
        <NumberField style={{ flex: 1 }} label="Bar load" unit={u.unit} value={m} onChange={setM} />
        <NumberField style={{ flex: 1 }} label="Displacement" unit="cm" value={d} onChange={setD} />
        <NumberField style={{ flex: 1 }} label="Con. time" unit="s" value={t} onChange={setT} />
      </Row>
      <MetricRow>
        <Metric label="Mean velocity" value={v ? v.toFixed(2) : '—'} unit="m/s" />
        <Metric label="Mean power" value={p ? p.toFixed(0) : '—'} unit="W" />
      </MetricRow>
      <Formula>P = m · g · (d / t)</Formula>
      <Note tone="limit">Assumes vertical bar motion and counts only work against gravity. It ignores the force that accelerates the bar and the athlete’s body mass, so it under-states peak power. Peak power needs a measured velocity curve.</Note>
    </Panel>
  );
}

function Scores({ kind }: { kind: 'dots' | 'wilks' | 'gl' }) {
  const profile = useStore((s) => s.profile);
  const u = useUnits();
  const [total, setTotal] = useState<number | undefined>(u.unit === 'kg' ? 600 : 1320);
  const [bw, setBw] = useState<number | undefined>(profile.bodyweightKg ? Math.round(u.fromKg(profile.bodyweightKg) * 10) / 10 : undefined);
  const [sex, setSex] = useState<Sex>(profile.sex ?? 'male');
  const [event, setEvent] = useState<GlEvent>('classic-powerlifting');
  const ok = total && bw;
  const tk = total ? u.toKg(total) : 0;
  const bk = bw ? u.toKg(bw) : 0;
  const value = !ok ? null : kind === 'dots' ? dots(tk, bk, sex) : kind === 'wilks' ? wilks(tk, bk, sex) : ipfGl(tk, bk, sex, event);
  return (
    <Panel label={kind === 'dots' ? 'DOTS calculator' : kind === 'wilks' ? 'Wilks calculator' : 'IPF GL calculator'}>
      <Row>
        <NumberField style={{ flex: 1 }} label={kind === 'gl' && event.includes('bench') ? 'Bench result' : 'Total'} unit={u.unit} value={total} onChange={setTotal} />
        <NumberField style={{ flex: 1 }} label="Bodyweight" unit={u.unit} value={bw} onChange={setBw} />
      </Row>
      <Segmented options={[{ value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }]} value={sex} onChange={setSex} />
      {kind === 'gl' && (
        <Segmented options={[{ value: 'classic-powerlifting', label: 'Classic PL' }, { value: 'equipped-powerlifting', label: 'Equipped PL' }, { value: 'classic-bench', label: 'Classic bench' }, { value: 'equipped-bench', label: 'Eq. bench' }]} value={event} onChange={setEvent} />
      )}
      <Metric label="Score" value={value ? value.toFixed(2) : '—'} />
      <Formula>
        {kind === 'dots' ? 'DOTS = total × 500 / (a + b·bw + c·bw² + d·bw³ + e·bw⁴)' : kind === 'wilks' ? 'Wilks = total × 500 / (a + b·bw + … + f·bw⁵)  (1994)' : 'GL = result × 100 / (A − B·e^(−C·bw))  (IPF 2020)'}
      </Formula>
      <T v="small">{kind === 'dots' ? 'Bodyweight is clamped to 40–210 kg (men) / 40–150 kg (women).' : kind === 'wilks' ? 'Original 1994 Wilks coefficients; replaced by Wilks-2 and IPF GL in many federations.' : 'Coefficients for the selected event and sex, from the IPF 2020 GL formula.'}</T>
    </Panel>
  );
}

function BodyweightTrend() {
  const log = useStore((s) => s.bodyweightLog);
  const u = useUnits();
  const t = trend(log.map((b) => ({ date: b.date, value: b.kg })));
  const last7 = log.slice(-7).map((x) => x.kg);
  return (
    <Panel label="Bodyweight trend">
      <MetricRow>
        <Metric label="7-entry average" value={last7.length ? u.show(mean(last7)) : '—'} unit={u.unit} />
        <Metric label="Weekly change" value={t ? `${t.perWeek >= 0 ? '+' : ''}${u.show(t.perWeek, 2)}` : '—'} unit={u.unit} sub={t ? `${t.n} entries, R² ${t.r2.toFixed(2)}` : 'Needs 3+ entries over 2+ weeks'} />
      </MetricRow>
      <Formula>Linear regression of logged bodyweight over time</Formula>
      <T v="small">Daily bodyweight fluctuates with water and food; averages and trends are more meaningful than single readings.</T>
    </Panel>
  );
}

function TrainingMax() {
  const u = useUnits();
  const [max, setMax] = useState<number | undefined>(200);
  const [pct, setPct] = useState<number | undefined>(90);
  return (
    <Panel label="Training max calculator">
      <Row>
        <NumberField style={{ flex: 1 }} label="1RM" unit={u.unit} value={max} onChange={setMax} />
        <NumberField style={{ flex: 1 }} label="Percent" unit="%" value={pct} onChange={setPct} />
      </Row>
      <Metric label="Training max" value={max && pct ? trainingMax(max, pct).toFixed(1) : '—'} unit={u.unit} />
      <Formula>TM = 1RM × p / 100</Formula>
      <View style={{ gap: space.xs }}>
        <T v="small">Programs use a training max (often 85–90%) so planned percentages stay achievable on normal days.</T>
      </View>
    </Panel>
  );
}
