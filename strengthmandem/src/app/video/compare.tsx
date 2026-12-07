import { useEventListener } from 'expo';
import { useLocalSearchParams } from 'expo-router';
import { useVideoPlayer, VideoView, type VideoPlayer } from 'expo-video';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { BarPathPlot } from '@/components/charts';
import { Icon } from '@/components/Icon';
import { EmptyState, IconButton, ListRow, Note, Panel, Row, Screen, Segmented, T, Table } from '@/components/ui';
import { exerciseName } from '@/data/exercises';
import { useUnits } from '@/hooks/useUnits';
import { formatDate } from '@/lib/dates';
import type { VideoAnalysis } from '@/lib/types';
import { barPathSummary, pointsBetween, repMetrics, setSummary } from '@/lib/video';
import { configurePlayer, seekPlayer } from '@/services/player';
import { useStore } from '@/store';
import { color, space } from '@/theme';

export default function Compare() {
  const params = useLocalSearchParams<{ a?: string; b?: string }>();
  const analyses = useStore((s) => s.analyses);
  const [aId, setAId] = useState(params.a);
  const [bId, setBId] = useState(params.b);
  const a = analyses.find((x) => x.id === aId);
  const b = analyses.find((x) => x.id === bId);
  const u = useUnits();

  if (analyses.length < 2) return <Screen back title="Compare videos"><EmptyState icon="video" title="Two analyses needed" body="Analyse at least two lifting videos to compare them side by side." /></Screen>;

  if (!a || !b) {
    const choosing = !a ? 'first' : 'second';
    return (
      <Screen back label="Compare" title={`Choose the ${choosing} video`}>
        <Panel>
          {[...analyses].sort((x, y) => y.createdAt.localeCompare(x.createdAt)).filter((x) => x.id !== aId).map((x) => (
            <ListRow key={x.id} icon="video" title={`${exerciseName(x.exerciseId)}${x.weightKg ? ` · ${u.w(x.weightKg)}` : ''}`} subtitle={`${formatDate(x.createdAt, 'long')} · ${x.reps.length} reps`} onPress={() => (!a ? setAId(x.id) : setBId(x.id))} />
          ))}
        </Panel>
      </Screen>
    );
  }
  return <Side a={a} b={b} onReset={() => setBId(undefined)} />;
}

function usePlayer(a: VideoAnalysis) {
  const player = useVideoPlayer(a.uri, configurePlayer);
  const [t, setT] = useState(0);
  useEventListener(player, 'timeUpdate', ({ currentTime }) => setT(currentTime));
  return { player, t };
}

function Side({ a, b, onReset }: { a: VideoAnalysis; b: VideoAnalysis; onReset: () => void }) {
  const u = useUnits();
  const pa = usePlayer(a);
  const pb = usePlayer(b);
  const [align, setAlign] = useState<'start' | 'rep1'>('rep1');
  const [playing, setPlaying] = useState(false);
  const offset = (x: VideoAnalysis) => (align === 'rep1' && x.reps[0] ? x.reps[0].start : x.trimStart ?? 0);
  const both = (fn: (p: VideoPlayer, x: VideoAnalysis) => void) => {
    fn(pa.player, a);
    fn(pb.player, b);
  };
  const syncTo = (rel: number) => both((p, x) => seekPlayer(p, Math.max(0, offset(x) + rel)));
  const rel = pa.t - offset(a);
  const frame = 1 / Math.min(a.fps, b.fps);
  const ma = repMetrics(a);
  const mb = repMetrics(b);
  const sa = setSummary(ma);
  const sb = setSummary(mb);
  const pathA = barPathSummary(a);
  const pathB = barPathSummary(b);

  return (
    <Screen back label="Compare" title={`${exerciseName(a.exerciseId)} vs ${exerciseName(b.exerciseId)}`} right={<IconButton icon="close" label="Choose another video" onPress={onReset} />}>
      <Row gap={space.sm}>
        {[{ x: a, p: pa.player }, { x: b, p: pb.player }].map(({ x, p }, i) => (
          <View key={x.id} style={{ flex: 1, gap: 4 }}>
            <View style={{ aspectRatio: x.width && x.height ? x.width / x.height : 9 / 16, backgroundColor: '#000', borderRadius: 6, overflow: 'hidden', maxHeight: 360 }}>
              <VideoView player={p} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls={false} />
            </View>
            <T v="label" style={{ color: i ? color.blue : color.cyan }}>{`${formatDate(x.createdAt)} · ${x.weightKg ? u.w(x.weightKg) : '—'}`}</T>
          </View>
        ))}
      </Row>
      <Segmented label="Synchronise" options={[{ value: 'rep1', label: 'At first marked rep' }, { value: 'start', label: 'At video start' }]} value={align} onChange={(v) => { setAlign(v); syncTo(0); }} />
      <Row style={{ justifyContent: 'center' }}>
        <IconButton icon="step-back" label="Previous frame" onPress={() => syncTo(rel - frame)} />
        <Pressable accessibilityRole="button" accessibilityLabel={playing ? 'Pause both' : 'Play both'} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: color.cyan, alignItems: 'center', justifyContent: 'center' }}
          onPress={() => { if (playing) both((p) => p.pause()); else both((p) => p.play()); setPlaying(!playing); }}>
          <Icon name={playing ? 'pause' : 'play'} size={20} tint={color.obsidian} />
        </Pressable>
        <IconButton icon="step-forward" label="Next frame" onPress={() => syncTo(rel + frame)} />
      </Row>
      <T v="mono" style={{ textAlign: 'center' }}>{`+${rel.toFixed(2)} s from sync point`}</T>
      <Note tone="limit">Playback is synchronised by start position; the two players can drift slightly while playing. Step frame by frame for exact comparison.</Note>

      <Panel label="Set comparison">
        <Table
          head={['', 'Reps', 'Mean v', 'VL %', 'Con. CV %', 'H. drift cm']}
          rows={[
            ['A', sa.reps, sa.meanVelocities.length ? (sa.meanVelocities.reduce((s, v) => s + v, 0) / sa.meanVelocities.length).toFixed(2) : '—', sa.velocityLoss?.toFixed(0) ?? '—', sa.durationCv?.toFixed(0) ?? '—', pathA.horizontalM != null ? (pathA.horizontalM * 100).toFixed(1) : '—'],
            ['B', sb.reps, sb.meanVelocities.length ? (sb.meanVelocities.reduce((s, v) => s + v, 0) / sb.meanVelocities.length).toFixed(2) : '—', sb.velocityLoss?.toFixed(0) ?? '—', sb.durationCv?.toFixed(0) ?? '—', pathB.horizontalM != null ? (pathB.horizontalM * 100).toFixed(1) : '—'],
          ]}
        />
      </Panel>
      <Panel label="Rep-by-rep">
        <Table
          head={['Rep', 'Con A s', 'Con B s', 'v A', 'v B']}
          rows={Array.from({ length: Math.max(ma.length, mb.length) }, (_, i) => [i + 1, ma[i]?.concentric.toFixed(2) ?? '—', mb[i]?.concentric.toFixed(2) ?? '—', ma[i]?.meanVelocity?.toFixed(2) ?? '—', mb[i]?.meanVelocity?.toFixed(2) ?? '—'])}
        />
      </Panel>
      <Panel label="Bar paths (first rep)">
        <BarPathPlot paths={[a, b].map((x, i) => ({ name: i ? 'B' : 'A', points: x.reps[0] ? pointsBetween(x.barPath, x.reps[0].start, x.reps[0].end) : x.barPath }))} />
        <T v="small">Paths are drawn on a shared scale only when both videos were filmed from a similar distance; otherwise compare their shapes.</T>
      </Panel>
    </Screen>
  );
}
