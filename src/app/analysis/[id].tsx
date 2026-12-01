import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { Ball } from '@/components/game/Ball';
import { StatsTable } from '@/components/game/StatsTable';
import { ScoreChart } from '@/components/ScoreChart';
import { AppText } from '@/components/ui/AppText';
import { Card, Chip, EmptyState, SectionTitle } from '@/components/ui/Controls';
import { Screen } from '@/components/ui/Screen';
import { StatGrid } from '@/components/ui/StatGrid';
import { ALL_BALLS, analyseMatch, formatClock, formatDuration, matchTotals } from '@/engine';
import { useApp } from '@/store';
import { MAX_CONTENT_WIDTH, space, tabular } from '@/theme';
import { matchTitle } from '@/utils/format';

const COLUMNS = [
  { key: 'ppv', label: 'PPV' },
  { key: 'avg', label: 'Avg' },
  { key: 'visits', label: 'Visits' },
  { key: 'scoring', label: 'Score' },
  { key: 'shot', label: 'Sec' },
  { key: 'fouls', label: 'Fouls' },
];

export default function AnalysisScreen() {
  const window = useWindowDimensions();
  const { id } = useLocalSearchParams<{ id: string }>();
  const match = useApp((s) => s.matches.find((m) => m.id === id));
  const [picked, setPicked] = useState(0);

  if (!match) {
    return (
      <Screen title="Match analysis">
        <EmptyState icon="alert" title="Match not found" message="This match is no longer saved on this device." />
      </Screen>
    );
  }

  const analysis = analyseMatch(match);
  const totals = matchTotals(match, true);
  const { config } = match;
  const frame = analysis.frames[Math.min(picked, analysis.frames.length - 1)];
  const width = Math.min(window.width, MAX_CONTENT_WIDTH) - space.lg * 4 - 2;
  const anyShots = analysis.players.some((p) => p.hasShots);

  return (
    <Screen title="Match analysis" subtitle={matchTitle(config)}>
      <StatGrid
        stats={[
          { label: 'Longest frame', value: analysis.longestFrame?.ms ? formatClock(analysis.longestFrame.ms) : '-', note: analysis.longestFrame ? `Frame ${analysis.longestFrame.number}` : undefined },
          { label: 'Shortest frame', value: analysis.shortestFrame?.ms ? formatClock(analysis.shortestFrame.ms) : '-', note: analysis.shortestFrame ? `Frame ${analysis.shortestFrame.number}` : undefined },
          { label: 'Lead changes', value: analysis.frames.reduce((sum, f) => sum + f.leadChanges, 0) },
        ]}
      />

      {frame ? (
        <View style={styles.section}>
          <SectionTitle>Score through the frame</SectionTitle>
          {analysis.frames.length > 1 ? (
            <View style={styles.chips}>
              {analysis.frames.map((f, i) => (
                <Chip key={f.number} label={`Frame ${f.number}`} selected={f === frame} onPress={() => setPicked(i)} />
              ))}
            </View>
          ) : null}
          <Card>
            {frame.timeline && frame.timeline.length > 1 ? (
              <ScoreChart key={frame.number} config={config} timeline={frame.timeline} winnerId={match.frames.find((f) => f.number === frame.number)?.result?.winnerId ?? null} width={width} />
            ) : (
              <AppText tone="muted">Shot by shot figures are kept for matches finished from this version on.</AppText>
            )}
            {frame.ms !== null ? (
              <AppText variant="caption" tone="dim">
                {formatDuration(frame.ms)} · {frame.leadChanges} lead {frame.leadChanges === 1 ? 'change' : 'changes'}
              </AppText>
            ) : null}
          </Card>
        </View>
      ) : null}

      <View style={styles.section}>
        <SectionTitle>Players</SectionTitle>
        <Card>
          <StatsTable
            columns={COLUMNS}
            rows={analysis.players.map((p) => ({
              id: p.id,
              name: config.players.find((x) => x.id === p.id)?.name ?? '',
              highlight: match.winnerIds.includes(p.id),
              values: {
                ppv: p.pointsPerVisit.toFixed(1),
                avg: p.averageBreak.toFixed(1),
                visits: p.visits,
                scoring: p.scoringVisits,
                shot: p.secondsPerShot === null ? '-' : Math.round(p.secondsPerShot),
                fouls: totals[p.id].fouls,
              },
            }))}
          />
          <AppText variant="caption" tone="muted">
            PPV = points per visit. Avg = average break. Score = visits with a pot. Sec = seconds per shot, leaving out gaps over
            three minutes.
          </AppText>
        </Card>
      </View>

      {anyShots ? (
        <View style={styles.section}>
          <SectionTitle>Balls potted</SectionTitle>
          <Card>
            <View style={styles.potRow}>
              <View style={styles.potName} />
              {ALL_BALLS.map((ball) => (
                <View key={ball} style={styles.potCell}><Ball ball={ball} size={24} /></View>
              ))}
            </View>
            {analysis.players.map((p) => (
              <View key={p.id} style={styles.potRow}>
                <AppText style={styles.potName} variant="caption" numberOfLines={1}>{config.players.find((x) => x.id === p.id)?.name}</AppText>
                {ALL_BALLS.map((ball) => (
                  <View key={ball} style={styles.potCell}>
                    <AppText variant="strong" style={tabular}>{p.potted[ball]}</AppText>
                  </View>
                ))}
              </View>
            ))}
          </Card>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  potRow: { flexDirection: 'row', alignItems: 'center' },
  potName: { width: 76 },
  potCell: { flex: 1, alignItems: 'center' },
});
