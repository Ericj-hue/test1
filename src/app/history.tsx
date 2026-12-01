import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { MatchRow } from '@/components/MatchRow';
import { Button } from '@/components/ui/Button';
import { EmptyState, SectionTitle, Segmented } from '@/components/ui/Controls';
import { Screen } from '@/components/ui/Screen';
import { StatGrid } from '@/components/ui/StatGrid';
import { formatClock, matchTotals, totalFrameTime } from '@/engine';
import { finishedMatches, unfinishedMatches, useApp } from '@/store';
import { space } from '@/theme';

export default function HistoryScreen() {
  const matches = useApp((state) => state.matches);
  const active = unfinishedMatches({ matches });
  const all = finishedMatches({ matches });
  const [filter, setFilter] = useState<'all' | 'two' | 'multi'>('all');
  const finished = all.filter((m) => filter === 'all' || (m.config.players.length === 2) === (filter === 'two'));
  const time = finished.reduce((sum, m) => sum + (totalFrameTime(m) ?? 0), 0);
  const high = Math.max(0, ...finished.flatMap((m) => Object.values(matchTotals(m)).map((t) => t.highestBreak)));

  return (
    <Screen
      title="Match history"
      subtitle={matches.length > 0 ? `${all.length} finished · ${active.length} in progress` : undefined}>
      {matches.length === 0 ? (
        <EmptyState
          icon="clock"
          title="No matches yet"
          message="Finished matches are kept here so you can look back at scores, breaks and results."
          action={<Button label="Start a match" variant="primary" icon="plus" onPress={() => router.push('/new-match')} />}
        />
      ) : null}

      {active.length > 0 ? (
        <View style={styles.section}>
          <SectionTitle>In progress</SectionTitle>
          {active.map((match) => (
            <MatchRow key={match.id} match={match} />
          ))}
        </View>
      ) : null}

      {all.length > 0 ? (
        <>
          <StatGrid
            stats={[
              { label: 'Frames', value: finished.reduce((sum, m) => sum + m.frames.length, 0) },
              { label: 'Table time', value: formatClock(time) },
              { label: 'Highest break', value: high },
            ]}
          />
          <Segmented
            label="Show"
            value={filter}
            onChange={setFilter}
            options={[{ value: 'all', label: 'All' }, { value: 'two', label: '2 players' }, { value: 'multi', label: '3 or more' }]}
          />
        </>
      ) : null}

      {finished.length > 0 ? (
        <View style={styles.section}>
          <SectionTitle>Finished</SectionTitle>
          {finished.map((match) => (
            <MatchRow key={match.id} match={match} />
          ))}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.sm },
});
