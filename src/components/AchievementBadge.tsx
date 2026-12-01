import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Controls';
import { Icon } from '@/components/ui/Icon';
import { formatDate, type AchievementProgress } from '@/engine';
import { gradient, space, tabular, useTheme } from '@/theme';

export function AchievementBadge({ progress }: { progress: AchievementProgress }) {
  const theme = useTheme();
  const { achievement, value, unlockedAt } = progress;
  const earned = unlockedAt !== null;
  return (
    <Card style={[styles.card, earned && { borderColor: theme.accent }]}>
      <View
        accessible
        accessibilityLabel={`${achievement.title}. ${achievement.description}. ${earned ? 'Earned' : `${value} of ${achievement.target}`}`}
        style={styles.row}>
        <View style={[styles.medal, { borderColor: earned ? theme.accent : theme.border, backgroundColor: theme.surfaceRaised }, earned && gradient(theme.metal)]}>
          <Icon name={earned ? 'award' : 'target'} size={22} color={earned ? theme.onAccent : theme.textMuted} />
        </View>
        <View style={styles.text}>
          <AppText variant="strong" tone={earned ? 'default' : 'dim'}>{achievement.title}</AppText>
          <AppText variant="caption" tone="muted">{achievement.description}</AppText>
        </View>
        <AppText variant="caption" tone={earned ? 'accent' : 'muted'} style={tabular}>
          {earned ? formatDate(unlockedAt) : `${value} / ${achievement.target}`}
        </AppText>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  medal: { width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 1 },
});
