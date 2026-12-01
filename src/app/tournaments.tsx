import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card, EmptyState } from '@/components/ui/Controls';
import { Icon } from '@/components/ui/Icon';
import { Screen } from '@/components/ui/Screen';
import { useApp } from '@/store';
import { space, useTheme } from '@/theme';
import { friendlyDate, plural } from '@/utils/format';

export default function TournamentsScreen() {
  const theme = useTheme();
  const tournaments = useApp((s) => s.tournaments);
  return (
    <Screen
      title="Tournaments"
      footer={<Button label="New tournament" icon="plus" variant="primary" size="lg" onPress={() => router.push('/new-tournament')} testID="new-tournament" />}>
      {tournaments.length === 0 ? (
        <EmptyState icon="award" title="No tournaments yet" message="Run a knockout or a league for 3 to 32 players. The draw, results and champion are worked out for you." />
      ) : null}
      {tournaments.map((t) => {
        const played = t.fixtures.filter((f) => f.winnerId && !f.bye).length;
        const total = t.fixtures.filter((f) => !f.bye).length;
        const champion = t.players.find((p) => p.id === t.championId);
        return (
          <Pressable
            key={t.id}
            onPress={() => router.push({ pathname: '/tournament/[id]', params: { id: t.id } })}
            accessibilityRole="button"
            accessibilityLabel={t.name}
            style={({ pressed }) => pressed && { opacity: 0.75 }}>
            <Card style={[styles.card, !champion && { borderColor: theme.accent }]}>
              <Icon name="award" size={28} color={theme.accent} />
              <View style={styles.text}>
                <AppText variant="heading" numberOfLines={1}>{t.name}</AppText>
                <AppText variant="caption" tone="dim" numberOfLines={1}>
                  {champion ? `Champion: ${champion.name}` : `${played} of ${plural(total, 'match', 'matches')} played`}
                </AppText>
                <AppText variant="caption" tone="muted" numberOfLines={1}>
                  {t.format === 'knockout' ? 'Knockout' : 'League'} · {plural(t.players.length, 'player')} · {friendlyDate(t.createdAt)}
                </AppText>
              </View>
              <Icon name="forward" size={18} color={theme.textMuted} />
            </Card>
          </Pressable>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  text: { flex: 1, gap: 2 },
});
