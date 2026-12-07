import { router, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { Badge, Button, EmptyState, ListRow, Panel, Row, Screen, Segmented, T } from '@/components/ui';
import { exerciseName, getExercise } from '@/data/exercises';
import { useUnits } from '@/hooks/useUnits';
import { relativeDay } from '@/lib/dates';
import { repMetrics, setSummary } from '@/lib/video';
import { useStore } from '@/store';
import { color, space } from '@/theme';

const CAPABILITIES: { label: string; status: 'ready' | 'manual' | 'needs-integration' }[] = [
  { label: 'Record / import video', status: 'ready' },
  { label: 'Frame-by-frame playback, slow motion, trim', status: 'ready' },
  { label: 'Rep segmentation & timing', status: 'manual' },
  { label: 'Bar path & velocity (calibrated)', status: 'manual' },
  { label: 'Joint & trunk angles (2D)', status: 'manual' },
  { label: 'Side-by-side comparison', status: 'ready' },
  { label: 'Automatic pose estimation / skeleton', status: 'needs-integration' },
  { label: 'Automatic bar detection & rep detection', status: 'needs-integration' },
];

export default function Analyze() {
  const analyses = useStore((s) => s.analyses);
  const u = useUnits();
  const [filter, setFilter] = useState<'all' | 'squat' | 'bench' | 'deadlift'>('all');
  const list = useMemo(
    () => [...analyses].filter((a) => filter === 'all' || getExercise(a.exerciseId)?.family === filter).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [analyses, filter],
  );

  return (
    <Screen label="Analyze" title="Lift analysis">
      <T v="body">How did I move? How did the barbell move? Record a set, mark it frame by frame, and measure.</T>
      <Row>
        <Button title="New analysis" icon="video" onPress={() => router.push('/video/new')} style={{ flex: 1 }} />
        <Button variant="secondary" title="Compare" onPress={() => router.push('/video/compare')} style={{ flex: 1 }} disabled={analyses.length < 2} />
      </Row>

      <Panel label="Analysis engine">
        {CAPABILITIES.map((c) => (
          <Row key={c.label}>
            <T v="small" style={{ flex: 1, color: color.textDim }}>{c.label}</T>
            <Badge
              text={c.status === 'ready' ? 'Ready' : c.status === 'manual' ? 'Manual marking' : 'Needs CV model'}
              tone={c.status === 'ready' ? color.success : c.status === 'manual' ? color.ice : color.textMuted}
            />
          </Row>
        ))}
        <T v="small">Manual marking means you place the points; the app does the measuring and the maths, and shows the uncertainty.</T>
      </Panel>

      <View style={{ gap: space.sm }}>
        <T v="label">Analysis history</T>
        <Segmented options={[{ value: 'all', label: 'All' }, { value: 'squat', label: 'Squat' }, { value: 'bench', label: 'Bench' }, { value: 'deadlift', label: 'Deadlift' }]} value={filter} onChange={setFilter} />
      </View>
      <Panel>
        {list.length ? (
          list.map((a) => {
            const s = setSummary(repMetrics(a));
            return (
              <ListRow
                key={a.id}
                icon="video"
                title={`${exerciseName(a.exerciseId)}${a.weightKg ? ` · ${u.w(a.weightKg)}` : ''}`}
                subtitle={`${relativeDay(a.createdAt)} · ${a.angle} · ${s.reps} reps${a.barPath.length ? ` · ${a.barPath.length} bar points` : ''}${s.velocityLoss != null ? ` · VL ${s.velocityLoss.toFixed(0)}%` : ''}`}
                onPress={() => router.push(`/video/${a.id}` as Href)}
              />
            );
          })
        ) : (
          <EmptyState icon="analyze" title="No analyses yet" body="Your first analysis takes about five minutes: record a set, mark the reps, track the bar." action={<Button title="Analyze a lift" onPress={() => router.push('/video/new')} />} />
        )}
      </Panel>
    </Screen>
  );
}
