import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AchievementBadge } from '@/components/AchievementBadge';
import { AppText } from '@/components/ui/AppText';
import { Card, Chip, EmptyState, SectionTitle } from '@/components/ui/Controls';
import { Screen } from '@/components/ui/Screen';
import { achievementProgress, ACHIEVEMENTS, type AchievementGroup } from '@/engine';
import { useApp } from '@/store';
import { gradient, space, tabular, useTheme } from '@/theme';

const GROUPS: AchievementGroup[] = ['Breaks', 'Matches', 'Skill', 'Dedication'];

export default function AchievementsScreen() {
  const theme = useTheme();
  const { player } = useLocalSearchParams<{ player?: string }>();
  const profiles = useApp((s) => s.profiles);
  const matches = useApp((s) => s.matches);
  const [chosen, setChosen] = useState<string | null>(player ?? null);
  const profile = profiles.find((p) => p.id === chosen) ?? profiles[0];

  if (!profile) {
    return (
      <Screen title="Achievements">
        <EmptyState icon="target" title="No players yet" message="Play a match and badges are earned automatically." />
      </Screen>
    );
  }

  const progress = achievementProgress(matches, profile.id);
  const earned = progress.filter((p) => p.unlockedAt !== null).length;

  return (
    <Screen title="Achievements" subtitle={`${earned} of ${ACHIEVEMENTS.length} earned`}>
      <View style={styles.chips}>
        {profiles.map((p) => (
          <Chip key={p.id} label={p.name} selected={p.id === profile.id} onPress={() => setChosen(p.id)} />
        ))}
      </View>
      <Card>
        <View style={styles.summary}>
          <AppText variant="heading" style={styles.flex} numberOfLines={1}>{profile.name}</AppText>
          <AppText tone="accent" style={[styles.big, tabular]}>{Math.round((earned / ACHIEVEMENTS.length) * 100)}%</AppText>
        </View>
        <View style={[styles.track, { backgroundColor: theme.surfaceRaised }]}>
          <View style={[styles.fill, { width: `${(earned / ACHIEVEMENTS.length) * 100}%`, backgroundColor: theme.accent }, gradient(theme.metal)]} />
        </View>
      </Card>
      {GROUPS.map((group) => (
        <View key={group} style={styles.section}>
          <SectionTitle>{group}</SectionTitle>
          {progress.filter((p) => p.achievement.group === group).map((p) => (
            <AchievementBadge key={p.achievement.id} progress={p} />
          ))}
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  summary: { flexDirection: 'row', alignItems: 'center' },
  big: { fontSize: 26, lineHeight: 32, fontWeight: '900' },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  section: { gap: space.sm },
});
