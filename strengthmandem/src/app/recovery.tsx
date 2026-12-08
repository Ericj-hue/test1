import { useState } from 'react';

import { LineChart } from '@/components/charts';
import { Button, Expandable, Metric, MetricRow, Note, NumberField, Panel, Row, Screen, Segmented, T, Table } from '@/components/ui';
import { useUnits } from '@/hooks/useUnits';
import { readiness } from '@/lib/analytics';
import { formatDate, isoDay } from '@/lib/dates';
import { uid } from '@/lib/id';
import { mean } from '@/lib/stats';
import type { RecoveryEntry } from '@/lib/types';
import { useStore } from '@/store';
import { color } from '@/theme';

const SCALE = ['1', '2', '3', '4', '5'];

export default function Recovery() {
  const entries = useStore((s) => s.recovery);
  const saveEntry = useStore((s) => s.saveRecovery);
  const logBodyweight = useStore((s) => s.logBodyweight);
  const u = useUnits();
  const today = isoDay();
  const existing = entries.find((e) => e.date === today);
  const [e, setE] = useState<RecoveryEntry>(existing ?? { id: uid('r_'), date: today });
  const [saved, setSaved] = useState(false);
  const set = (p: Partial<RecoveryEntry>) => { setE((x) => ({ ...x, ...p })); setSaved(false); };
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  const ready = readiness(entries, existing);
  const last7 = sorted.slice(-7);
  const avg = (k: keyof RecoveryEntry) => {
    const v = last7.map((x) => x[k]).filter((x): x is number => typeof x === 'number');
    return v.length ? mean(v) : null;
  };
  const series = (k: keyof RecoveryEntry) => sorted.filter((x) => typeof x[k] === 'number').map((x) => ({ x: new Date(x.date).getTime(), y: x[k] as number }));
  const scale = (label: string, key: 'sleepQuality' | 'soreness' | 'energy' | 'stress', hint: string) => (
    <Segmented label={`${label} — ${hint}`} options={SCALE.map((v) => ({ value: v, label: v }))} value={e[key] ? String(e[key]) : ''} onChange={(v) => set({ [key]: parseInt(v, 10) })} />
  );

  return (
    <Screen back label="Athlete monitoring" title="Recovery & readiness">
      <Panel label={`Check-in · ${formatDate(today, 'long')}`}>
        <Row>
          <NumberField style={{ flex: 1 }} label="Sleep" unit="h" value={e.sleepH} onChange={(sleepH) => set({ sleepH })} />
          <NumberField style={{ flex: 1 }} label="Bodyweight" unit={u.unit} value={e.bodyweightKg ? Math.round(u.fromKg(e.bodyweightKg) * 10) / 10 : undefined} onChange={(v) => set({ bodyweightKg: v ? u.toKg(v) : undefined })} />
        </Row>
        {scale('Sleep quality', 'sleepQuality', '5 = excellent')}
        {scale('Muscle soreness', 'soreness', '5 = very sore')}
        {scale('Energy', 'energy', '5 = high')}
        {scale('Stress', 'stress', '5 = very stressed')}
        <Row>
          <NumberField style={{ flex: 1 }} label="Resting HR" unit="bpm" value={e.restingHr} onChange={(restingHr) => set({ restingHr })} />
          <NumberField style={{ flex: 1 }} label="HRV (if available)" unit="ms" value={e.hrvMs} onChange={(hrvMs) => set({ hrvMs })} />
        </Row>
        <Expandable title="Nutrition (optional)">
          <Row>
            <NumberField style={{ flex: 1 }} label="Calories" unit="kcal" value={e.caloriesKcal} onChange={(caloriesKcal) => set({ caloriesKcal })} />
            <NumberField style={{ flex: 1 }} label="Protein" unit="g" value={e.proteinG} onChange={(proteinG) => set({ proteinG })} />
          </Row>
          <Row>
            <NumberField style={{ flex: 1 }} label="Carbs" unit="g" value={e.carbsG} onChange={(carbsG) => set({ carbsG })} />
            <NumberField style={{ flex: 1 }} label="Fat" unit="g" value={e.fatG} onChange={(fatG) => set({ fatG })} />
            <NumberField style={{ flex: 1 }} label="Water" unit="L" value={e.waterL} onChange={(waterL) => set({ waterL })} />
          </Row>
        </Expandable>
        <Button
          title={saved ? 'Saved' : existing ? 'Update check-in' : 'Save check-in'}
          icon="check"
          onPress={() => {
            saveEntry(e);
            if (e.bodyweightKg && e.bodyweightKg !== existing?.bodyweightKg) logBodyweight(e.bodyweightKg, new Date().toISOString());
            setSaved(true);
          }}
        />
      </Panel>

      <Panel label="Training readiness">
        {ready ? (
          <>
            <Metric label="Readiness" value={String(ready.score)} unit="/ 100" tone={ready.score < 40 ? color.warning : color.text} sub={`Compared with your last ${ready.baselineDays} check-ins`} />
            <Table head={['', 'Measure', 'vs baseline']} rows={ready.components.map((c, i) => [i + 1, c.label, `${c.z >= 0 ? '+' : ''}${c.z.toFixed(1)} SD`])} highlight={(r, col) => (col === 2 ? (ready.components[r].z < -1 ? color.warning : ready.components[r].z > 1 ? color.success : undefined) : undefined)} />
          </>
        ) : (
          <T v="small">{`A readiness score appears after today's check-in once you have at least 7 earlier check-ins (you have ${entries.filter((x) => x.date < today).length}).`}</T>
        )}
        <T v="small">50 = your usual. Each measure is compared with your own recent values (z-score), favourable direction positive. This is a self-report summary, not a medical or physiological measurement.</T>
      </Panel>

      <Panel label="Trends · 7-entry averages">
        <MetricRow>
          <Metric small label="Sleep" value={avg('sleepH')?.toFixed(1) ?? '—'} unit="h" />
          <Metric small label="Resting HR" value={avg('restingHr')?.toFixed(0) ?? '—'} unit="bpm" />
          <Metric small label="HRV" value={avg('hrvMs')?.toFixed(0) ?? '—'} unit="ms" />
          <Metric small label="Protein" value={avg('proteinG')?.toFixed(0) ?? '—'} unit="g" />
          <Metric small label="Calories" value={avg('caloriesKcal')?.toFixed(0) ?? '—'} unit="kcal" />
        </MetricRow>
        <T v="label">Sleep (h)</T>
        <LineChart height={130} series={[{ name: 'Sleep', points: series('sleepH') }]} />
        <T v="label">Resting HR & HRV</T>
        <LineChart height={130} area={false} series={[{ name: 'RHR', points: series('restingHr') }, { name: 'HRV', points: series('hrvMs'), color: color.violet }]} />
      </Panel>
      <Note tone="limit">Wearable sync is not connected; values are entered by hand. Nothing here is a diagnosis.</Note>
    </Screen>
  );
}
