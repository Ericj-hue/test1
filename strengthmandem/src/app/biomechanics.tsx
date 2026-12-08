import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ScatterChart } from '@/components/charts';
import { Badge, Button, EmptyState, EstimateTag, ListRow, Metric, MetricRow, Note, NumberField, Panel, Row, Screen, Segmented, T, Table } from '@/components/ui';
import { exerciseName, FAMILY_LABEL, getExercise, regionVariations, STICKING_REGIONS } from '@/data/exercises';
import { formatDate } from '@/lib/dates';
import type { LiftFamily } from '@/lib/types';
import { anglesByLabel, barPathSummary, repMetrics, setSummary } from '@/lib/video';
import { useStore } from '@/store';
import { color, space } from '@/theme';

type Tab = 'lab' | 'sticking' | 'profile';

const OBSERVABLE: Record<LiftFamily, { item: string; how: 'tool' | 'timing' | 'cv' | 'limited' }[]> = {
  squat: [
    { item: 'Hip, knee, ankle angles', how: 'tool' },
    { item: 'Trunk inclination', how: 'tool' },
    { item: 'Squat depth (bar travel)', how: 'tool' },
    { item: 'Bar path & bar position', how: 'tool' },
    { item: 'Descent / ascent duration', how: 'timing' },
    { item: 'Rep consistency', how: 'timing' },
    { item: 'Continuous joint tracking', how: 'cv' },
  ],
  bench: [
    { item: 'Elbow & shoulder angles', how: 'tool' },
    { item: 'Touch point & bar path', how: 'tool' },
    { item: 'Range of motion', how: 'tool' },
    { item: 'Concentric duration & lockout', how: 'timing' },
    { item: 'Pressing symmetry (left vs right)', how: 'limited' },
    { item: 'Continuous joint tracking', how: 'cv' },
  ],
  deadlift: [
    { item: 'Hip, knee angles at start', how: 'tool' },
    { item: 'Trunk inclination', how: 'tool' },
    { item: 'Bar distance from body & bar path', how: 'tool' },
    { item: 'Floor break, knee passage, lockout timing', how: 'timing' },
    { item: 'Movement duration', how: 'timing' },
    { item: 'Continuous joint tracking', how: 'cv' },
  ],
};
const HOW = {
  tool: ['Manual tool', color.ice],
  timing: ['Rep marks', color.success],
  cv: ['Needs CV model', color.textMuted],
  limited: ['Front view, limited', color.warning],
} as const;

export default function Biomechanics() {
  const params = useLocalSearchParams<{ tab?: Tab }>();
  const [tab, setTab] = useState<Tab>(params.tab ?? 'lab');
  const [lift, setLift] = useState<LiftFamily>('squat');
  return (
    <Screen back label="Science" title="Biomechanics laboratory">
      <Segmented options={[{ value: 'lab', label: 'Lab' }, { value: 'sticking', label: 'Sticking points' }, { value: 'profile', label: 'Body profile' }]} value={tab} onChange={setTab} />
      {tab !== 'profile' && <Segmented options={(['squat', 'bench', 'deadlift'] as LiftFamily[]).map((f) => ({ value: f, label: FAMILY_LABEL[f] }))} value={lift} onChange={setLift} />}
      {tab === 'lab' && <Lab lift={lift} />}
      {tab === 'sticking' && <Sticking lift={lift} />}
      {tab === 'profile' && <BodyProfile />}
    </Screen>
  );
}

function Lab({ lift }: { lift: LiftFamily }) {
  const analyses = useStore((s) => s.analyses).filter((a) => getExercise(a.exerciseId)?.family === lift).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const [selected, setSelected] = useState<string | null>(null);
  const current = analyses.find((a) => a.id === selected) ?? analyses[0];
  const labels = current ? Object.keys(anglesByLabel(current.angles)) : [];
  return (
    <>
      <Panel label={`What can be measured · ${FAMILY_LABEL[lift]}`}>
        {OBSERVABLE[lift].map((o) => (
          <Row key={o.item}>
            <T v="small" style={{ flex: 1, color: color.textDim }}>{o.item}</T>
            <Badge text={HOW[o.how][0]} tone={HOW[o.how][1]} />
          </Row>
        ))}
        <Note tone="limit">All measurements are 2D projections from a single camera. 3D reconstruction needs multiple cameras or a validated 3D pose model, which is not available — so no 3D values are shown.</Note>
      </Panel>
      {!current ? (
        <EmptyState icon="angle" title={`No ${FAMILY_LABEL[lift].toLowerCase()} videos yet`} body="Analyse a video and measure joint angles at key frames to build your lab data." action={<Button title="Analyze a lift" onPress={() => router.push('/video/new')} />} />
      ) : (
        <>
          <Panel label="Selected analysis" title={`${exerciseName(current.exerciseId)} · ${formatDate(current.createdAt, 'long')}`}>
            {analyses.length > 1 && (
              <Segmented options={analyses.slice(0, 4).map((a) => ({ value: a.id, label: formatDate(a.createdAt) }))} value={current.id} onChange={setSelected} />
            )}
            <ScatterChart
              points={current.angles.filter((m) => Number.isFinite(m.degrees)).map((m) => ({ x: m.t, y: m.degrees, group: labels.indexOf(m.label) }))}
              xLabel="Time (s)"
              yLabel="Angle (°)"
              groups={labels}
              height={200}
            />
            <Row><EstimateTag kind="2d" /><T v="small" style={{ flex: 1 }}>Joint-angle timeline from your measurements.</T></Row>
            <Button small variant="secondary" title="Open video workspace" onPress={() => router.push(`/video/${current.id}` as Href)} />
          </Panel>
          <Panel label="Rep-to-rep comparison">
            <Table
              head={['Date', 'Reps', 'Con CV %', 'VL %', 'Bar H cm', 'Bar V cm']}
              rows={analyses.slice(0, 8).map((a) => {
                const s = setSummary(repMetrics(a));
                const p = barPathSummary(a);
                return [formatDate(a.createdAt), s.reps, s.durationCv?.toFixed(0) ?? '—', s.velocityLoss?.toFixed(0) ?? '—', p.horizontalM != null ? (p.horizontalM * 100).toFixed(1) : '—', p.verticalM != null ? (p.verticalM * 100).toFixed(1) : '—'];
              })}
            />
            <T v="small">Compare yourself with your own earlier lifts — not with a universal standard.</T>
          </Panel>
          <Panel label="Angles across videos">
            <Table
              head={['Date', 'Measure', 'Min °', 'Max °', 'n']}
              rows={analyses.slice(0, 6).flatMap((a) => Object.entries(anglesByLabel(a.angles)).map(([label, ms]) => {
                const d = ms.map((m) => m.degrees).filter(Number.isFinite);
                return [formatDate(a.createdAt), label, d.length ? Math.min(...d).toFixed(0) : '—', d.length ? Math.max(...d).toFixed(0) : '—', d.length];
              }))}
            />
          </Panel>
        </>
      )}
    </>
  );
}

function Sticking({ lift }: { lift: LiftFamily }) {
  const analyses = useStore((s) => s.analyses).filter((a) => getExercise(a.exerciseId)?.family === lift);
  const tagged = analyses.filter((a) => a.stickingRegion);
  return (
    <>
      <Note title="Observed vs inferred">The region you mark is an observation: where the bar slowed. Why it slowed — position, technique or strength in that range — is an inference that needs testing, not a conclusion.</Note>
      {STICKING_REGIONS[lift].map((region) => {
        const n = tagged.filter((a) => a.stickingRegion === region).length;
        const vars = regionVariations(lift, region);
        return (
          <Panel key={region} label={region} accent={n ? color.cyan : undefined} action={<Badge text={`${n} video${n === 1 ? '' : 's'}`} tone={n ? color.cyan : color.textMuted} />}>
            {vars.map((v) => (
              <ListRow key={v.id} title={exerciseName(v.id)} subtitle={`May help because it ${v.why}.`} onPress={() => router.push(`/exercises/${v.id}` as Href)} />
            ))}
            {n > 0 && vars[0] && (
              <Button small variant="secondary" icon="flask" title="Test in Experiment Lab" onPress={() => router.push(`/experiments/new?exercise=${getExercise(analyses[0]?.exerciseId)?.id ?? ''}&b=${encodeURIComponent(`Add ${exerciseName(vars[0].id)}`)}&q=${encodeURIComponent(`Does adding ${exerciseName(vars[0].id)} change my ${region.toLowerCase()}?`)}` as Href)} />
            )}
          </Panel>
        );
      })}
      <T v="small">{`${tagged.length} of ${analyses.length} ${FAMILY_LABEL[lift].toLowerCase()} analyses have a sticking region marked. Mark it in the video workspace under Observations.`}</T>
    </>
  );
}

function BodyProfile() {
  const p = useStore((s) => s.profile);
  const update = useStore((s) => s.updateProfile);
  const ratio = (a?: number, b?: number) => (a && b ? (a / b).toFixed(2) : '—');
  return (
    <>
      <Panel label="Anthropometrics (optional)">
        <T v="small">Measure with a tape. These describe your levers so your lifts can be read in context. Skip any you don’t know.</T>
        <Row>
          <NumberField style={{ flex: 1 }} label="Height" unit="cm" value={p.heightCm} onChange={(heightCm) => update({ heightCm })} />
          <NumberField style={{ flex: 1 }} label="Wingspan" unit="cm" value={p.wingspanCm} onChange={(wingspanCm) => update({ wingspanCm })} />
        </Row>
        <Row>
          <NumberField style={{ flex: 1 }} label="Arm length" unit="cm" value={p.armCm} onChange={(armCm) => update({ armCm })} hint="Shoulder to wrist" />
          <NumberField style={{ flex: 1 }} label="Torso" unit="cm" value={p.torsoCm} onChange={(torsoCm) => update({ torsoCm })} hint="Hip joint to shoulder" />
        </Row>
        <Row>
          <NumberField style={{ flex: 1 }} label="Femur" unit="cm" value={p.femurCm} onChange={(femurCm) => update({ femurCm })} hint="Hip joint to knee" />
          <NumberField style={{ flex: 1 }} label="Tibia" unit="cm" value={p.tibiaCm} onChange={(tibiaCm) => update({ tibiaCm })} hint="Knee to ankle" />
        </Row>
        <NumberField label="Bodyweight" unit="kg" value={p.bodyweightKg} onChange={(bodyweightKg) => update({ bodyweightKg })} />
      </Panel>
      <Panel label="Proportions">
        <MetricRow>
          <Metric small label="Wingspan ÷ height" value={ratio(p.wingspanCm, p.heightCm)} />
          <Metric small label="Femur ÷ tibia" value={ratio(p.femurCm, p.tibiaCm)} />
          <Metric small label="Femur ÷ torso" value={ratio(p.femurCm, p.torsoCm)} />
          <Metric small label="Arm ÷ height" value={ratio(p.armCm, p.heightCm)} />
        </MetricRow>
        <View style={{ gap: space.sm }}>
          <T v="small">• A longer femur relative to torso usually means more forward trunk lean in the squat to keep the bar over mid-foot. More lean is not a fault in itself.</T>
          <T v="small">• Longer arms relative to height shorten the deadlift pull and lengthen the bench press range.</T>
          <T v="small">• These are general mechanical tendencies. StrengthMandem compares your movement with your own history, not with a template for an “ideal” body.</T>
        </View>
      </Panel>
    </>
  );
}
