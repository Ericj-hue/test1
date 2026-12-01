import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card, EmptyState, SectionTitle } from '@/components/ui/Controls';
import { useConfirm } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { goBack, Screen } from '@/components/ui/Screen';
import { useToast } from '@/components/ui/Toast';
import { isPlayable, roundName, standings, type Fixture, type Tournament } from '@/engine';
import { app, useApp } from '@/store';
import { gradient, radius, space, tabular, useTheme } from '@/theme';

export default function TournamentScreen() {
  const theme = useTheme();
  const confirm = useConfirm();
  const { id } = useLocalSearchParams<{ id: string }>();
  const tournament = useApp((s) => s.tournaments.find((t) => t.id === id));

  if (!tournament) {
    return (
      <Screen title="Tournament">
        <EmptyState icon="alert" title="Tournament not found" message="It has been deleted." />
      </Screen>
    );
  }

  const champion = tournament.players.find((p) => p.id === tournament.championId);
  const rounds = [...new Set(tournament.fixtures.map((f) => f.round))].sort((a, b) => a - b);

  const remove = async () => {
    const ok = await confirm({
      title: 'Delete this tournament?',
      message: 'The draw is removed. Matches already played stay in your history.',
      confirmLabel: 'Delete tournament',
      destructive: true,
    });
    if (!ok) return;
    app().deleteTournament(tournament.id);
    goBack();
  };

  return (
    <Screen title={tournament.name} subtitle={`${tournament.format === 'knockout' ? 'Knockout' : 'League'} · best of ${tournament.bestOf}`}>
      {champion ? (
        <Card style={[styles.champion, { borderColor: theme.accent }]}>
          <View style={[styles.trophy, { backgroundColor: theme.accent }, gradient(theme.metal)]}>
            <Icon name="award" size={36} color={theme.onAccent} />
          </View>
          <AppText variant="label" tone="accent">Champion</AppText>
          <AppText variant="display" center testID="champion">{champion.name}</AppText>
        </Card>
      ) : null}

      {tournament.format === 'roundRobin' ? <LeagueTable tournament={tournament} /> : null}

      {rounds.map((round) => (
        <View key={round} style={styles.section}>
          <SectionTitle>{roundName(tournament, round)}</SectionTitle>
          {tournament.fixtures.filter((f) => f.round === round).map((f) => (
            <FixtureCard key={f.id} tournament={tournament} fixture={f} />
          ))}
        </View>
      ))}
      <Button label="Delete tournament" icon="trash" variant="ghost" onPress={remove} testID="delete-tournament" />
    </Screen>
  );
}

function LeagueTable({ tournament }: { tournament: Tournament }) {
  const theme = useTheme();
  return (
    <View style={styles.section}>
      <SectionTitle>Table</SectionTitle>
      <Card style={styles.table}>
        <View style={styles.row}>
          <AppText variant="label" tone="muted" style={styles.flex}>Player</AppText>
          {['P', 'W', 'F', 'A'].map((h) => <AppText key={h} variant="label" tone="muted" style={styles.cell}>{h}</AppText>)}
        </View>
        {standings(tournament).map((s, i) => (
          <View key={s.id} style={styles.row}>
            <AppText variant="strong" style={[styles.flex, i === 0 && s.played > 0 && { color: theme.accent }]} numberOfLines={1}>
              {i + 1}. {tournament.players.find((p) => p.id === s.id)?.name}
            </AppText>
            {[s.played, s.won, s.framesFor, s.framesAgainst].map((v, n) => <AppText key={n} style={[styles.cell, tabular]}>{v}</AppText>)}
          </View>
        ))}
      </Card>
    </View>
  );
}

function FixtureCard({ tournament, fixture }: { tournament: Tournament; fixture: Fixture }) {
  const theme = useTheme();
  const toast = useToast();
  const matches = useApp((s) => s.matches);
  const open = matches.find((m) => m.id === fixture.matchId);
  const name = (id: string | null) => tournament.players.find((p) => p.id === id)?.name ?? (fixture.round === 0 && fixture.bye ? 'Bye' : 'To be decided');
  const [a, b] = fixture.score?.split(' - ') ?? ['', ''];

  const play = () => {
    const result = app().playFixture(tournament.id, fixture.id);
    if (result.ok) router.push({ pathname: '/game/[id]', params: { id: result.matchId } });
    else toast.show({ message: result.error, tone: 'warning' });
  };

  const side = (id: string | null, score: string) => {
    const won = fixture.winnerId !== null && fixture.winnerId === id;
    return (
      <View style={[styles.side, { backgroundColor: won ? theme.accentSoft : theme.surfaceRaised, borderColor: won ? theme.accent : 'transparent' }]}>
        <AppText variant="strong" style={styles.flex} tone={id ? (fixture.winnerId && !won ? 'muted' : 'default') : 'muted'} numberOfLines={1}>{name(id)}</AppText>
        <AppText style={[styles.score, tabular]} tone={won ? 'accent' : 'muted'}>{score}</AppText>
      </View>
    );
  };

  return (
    <Card style={styles.fixture}>
      {side(fixture.aId, a)}
      {side(fixture.bId, b)}
      {isPlayable(fixture) ? (
        <Button label={open ? 'Resume match' : 'Play match'} icon="play" size="sm" variant="primary" onPress={play} testID={`play-${fixture.id}`} />
      ) : fixture.winnerId && open ? (
        <Button label="View result" size="sm" onPress={() => router.push({ pathname: '/match/[id]', params: { id: open.id } })} />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { gap: space.sm },
  champion: { alignItems: 'center', paddingVertical: space.xl },
  trophy: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center', boxShadow: '0px 8px 30px rgba(233,188,85,0.45)' },
  table: { gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 34 },
  cell: { width: 34, textAlign: 'center' },
  fixture: { padding: space.md, gap: space.sm },
  side: { flexDirection: 'row', alignItems: 'center', minHeight: 42, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: space.md },
  score: { fontSize: 18, fontWeight: '900' },
});
