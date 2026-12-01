import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { Scoreboard, scoreboardHeight } from '@/components/game/Scoreboard';
import { Table3D } from '@/components/game/Table3D';
import { TablePanel } from '@/components/game/TablePanel';
import { AppText } from '@/components/ui/AppText';
import { Button, IconButton } from '@/components/ui/Button';
import { Chip, EmptyState, Segmented } from '@/components/ui/Controls';
import { Screen } from '@/components/ui/Screen';
import { describeEvent, formatClock, replaySteps } from '@/engine';
import { useApp } from '@/store';
import { MAX_CONTENT_WIDTH, radius, space, tabular, useTheme } from '@/theme';
import { matchTitle } from '@/utils/format';

const SPEEDS = [
  { value: 1800, label: 'Slow' },
  { value: 1000, label: 'Normal' },
  { value: 450, label: 'Fast' },
];

export default function ReplayScreen() {
  const theme = useTheme();
  const window = useWindowDimensions();
  const { id } = useLocalSearchParams<{ id: string }>();
  const match = useApp((s) => s.matches.find((m) => m.id === id));
  const [frameIndex, setFrameIndex] = useState(0);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1000);

  const frame = match?.frames[frameIndex];
  const config = match?.config;
  const steps = useMemo(() => (config && frame ? replaySteps(config, frame) : null), [config, frame]);
  const last = (steps?.length ?? 1) - 1;
  const at = Math.min(index, last);
  const running = playing && at < last;

  useEffect(() => {
    if (!running) return undefined;
    const timer = setTimeout(() => setIndex(at + 1), speed);
    return () => clearTimeout(timer);
  }, [at, running, speed]);

  if (!match || !config) {
    return (
      <Screen title="Replay">
        <EmptyState icon="alert" title="Match not found" message="This match is no longer saved on this device." />
      </Screen>
    );
  }

  const width = Math.min(window.width, MAX_CONTENT_WIDTH) - space.lg * 2;
  const step = steps?.[at];
  const choose = (n: number) => {
    setFrameIndex(n);
    setIndex(0);
    setPlaying(false);
  };

  return (
    <Screen title="Match replay" subtitle={matchTitle(config)}>
      {match.frames.length > 1 ? (
        <View style={styles.chips}>
          {match.frames.map((f, n) => (
            <Chip key={f.number} label={`Frame ${f.number}`} selected={n === frameIndex} onPress={() => choose(n)} />
          ))}
        </View>
      ) : null}

      {!steps || !step || !frame ? (
        <EmptyState icon="play" title="No replay for this frame" message="Replays are recorded for matches finished from this version on." />
      ) : (
        <>
          <Scoreboard config={config} state={step.state} wins={{}} width={width} maxHeight={scoreboardHeight(config.players.length)} />
          <Table3D key={frameIndex} state={step.state} width={width} totalReds={config.totalReds} />
          <TablePanel config={config} state={step.state} width={width} />
          <View style={[styles.caption, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <AppText variant="strong" center testID="replay-caption">
              {step.event ? describeEvent(step.event, config, step.strikerId) : 'Break-off'}
            </AppText>
            <AppText variant="caption" tone="muted" center style={tabular}>
              Shot {at} of {last} · {formatClock(step.seconds * 1000)}
            </AppText>
          </View>
          <View style={[styles.track, { backgroundColor: theme.surfaceRaised }]}>
            <View style={[styles.fill, { width: `${last > 0 ? (at / last) * 100 : 0}%`, backgroundColor: theme.accent }]} />
          </View>
          <View style={styles.controls}>
            <IconButton name="restart" label="Back to the start" filled onPress={() => { setIndex(0); setPlaying(false); }} />
            <IconButton name="back" label="Previous shot" filled disabled={at === 0} onPress={() => { setPlaying(false); setIndex(at - 1); }} testID="replay-prev" />
            <Button label={running ? 'Pause' : 'Play'} icon={running ? 'clock' : 'play'} variant="primary" onPress={() => { if (at >= last) setIndex(0); setPlaying(!running); }} testID="replay-play" />
            <IconButton name="forward" label="Next shot" filled disabled={at >= last} onPress={() => { setPlaying(false); setIndex(at + 1); }} testID="replay-next" />
          </View>
          <Segmented label="Replay speed" options={SPEEDS} value={speed} onChange={setSpeed} />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  caption: { borderRadius: radius.lg, borderWidth: 1, padding: space.md, gap: 2 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.md },
});
