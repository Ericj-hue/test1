import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button, IconButton } from '@/components/ui/Button';
import { Card, Chip, SectionTitle, Segmented } from '@/components/ui/Controls';
import { Screen } from '@/components/ui/Screen';
import { MAX_TOURNAMENT_PLAYERS, REDS_OPTIONS, type TournamentFormat } from '@/engine';
import { app, MAX_NAME_LENGTH, useApp } from '@/store';
import { radius, space, useTheme } from '@/theme';

export default function NewTournamentScreen() {
  const theme = useTheme();
  const profiles = useApp((s) => s.profiles);
  const [name, setName] = useState('');
  const [format, setFormat] = useState<TournamentFormat>('knockout');
  const [bestOf, setBestOf] = useState(1);
  const [totalReds, setTotalReds] = useState(15);
  const [names, setNames] = useState<string[]>([]);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | null>(null);

  const taken = new Set(names.map((n) => n.toLowerCase()));
  const add = (raw: string) => {
    const clean = raw.trim();
    if (!clean || taken.has(clean.toLowerCase()) || names.length >= MAX_TOURNAMENT_PLAYERS) return;
    setNames([...names, clean]);
    setTyped('');
    setError(null);
  };
  const shuffle = () => {
    const copy = [...names];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    setNames(copy);
  };
  const start = () => {
    const extra = typed.trim() && !taken.has(typed.trim().toLowerCase()) ? [...names, typed.trim()] : names;
    const result = app().startTournament({ name: name.trim() || 'Tournament', format, bestOf, totalReds, names: extra });
    if (result.ok) router.replace({ pathname: '/tournament/[id]', params: { id: result.tournamentId } });
    else setError(result.error);
  };

  const input = { color: theme.text, borderColor: theme.borderStrong, backgroundColor: theme.surfaceRaised };

  return (
    <Screen
      title="New tournament"
      footer={
        <View style={styles.footer}>
          {error ? <AppText tone="danger" variant="caption" center testID="tournament-error">{error}</AppText> : null}
          <Button label="Create tournament" icon="award" variant="primary" size="lg" onPress={start} testID="create-tournament" />
        </View>
      }>
      <View style={styles.section}>
        <SectionTitle>Name</SectionTitle>
        <TextInput value={name} onChangeText={setName} maxLength={MAX_NAME_LENGTH} placeholder="Club championship" placeholderTextColor={theme.textMuted} accessibilityLabel="Tournament name" testID="tournament-name" style={[styles.input, input]} />
      </View>
      <View style={styles.section}>
        <SectionTitle>Format</SectionTitle>
        <Segmented label="Format" value={format} onChange={setFormat} options={[{ value: 'knockout', label: 'Knockout' }, { value: 'roundRobin', label: 'League' }]} />
        <AppText variant="caption" tone="muted">
          {format === 'knockout' ? 'Lose and you are out. Byes are given when needed.' : 'Everyone plays everyone once. Most wins takes the title.'}
        </AppText>
      </View>
      <View style={styles.section}>
        <SectionTitle>Each match: best of</SectionTitle>
        <Segmented label="Best of" value={bestOf} onChange={setBestOf} options={[1, 3, 5, 7, 9].map((n) => ({ value: n, label: String(n) }))} />
        <Segmented label="Reds" value={totalReds} onChange={setTotalReds} options={REDS_OPTIONS.map((n) => ({ value: n as number, label: `${n} reds` }))} />
      </View>
      <View style={styles.section}>
        <SectionTitle right={<AppText variant="caption" tone="accent">{names.length} added</AppText>}>Players</SectionTitle>
        <Card>
          <View style={styles.row}>
            <TextInput value={typed} onChangeText={setTyped} onSubmitEditing={() => add(typed)} submitBehavior="submit" maxLength={MAX_NAME_LENGTH} placeholder="Player name" placeholderTextColor={theme.textMuted} autoCapitalize="words" autoCorrect={false} accessibilityLabel="Player name" testID="tournament-player" style={[styles.input, styles.flex, input]} />
            <IconButton name="plus" label="Add player" filled onPress={() => add(typed)} testID="tournament-add" />
          </View>
          {names.map((n, i) => (
            <View key={n} style={styles.row}>
              <AppText tone="muted" style={styles.seed}>{i + 1}</AppText>
              <AppText variant="strong" style={styles.flex} numberOfLines={1}>{n}</AppText>
              <IconButton name="close" label={`Remove ${n}`} size={18} onPress={() => setNames(names.filter((x) => x !== n))} />
            </View>
          ))}
          {names.length > 2 ? <Button label="Shuffle the draw" icon="shuffle" size="sm" onPress={shuffle} /> : null}
        </Card>
        <View style={styles.chips}>
          {profiles.filter((p) => !taken.has(p.name.toLowerCase())).slice(0, 20).map((p) => (
            <Chip key={p.id} label={p.name} icon="plus" onPress={() => add(p.name)} />
          ))}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  footer: { gap: space.sm },
  section: { gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44 },
  seed: { width: 24, textAlign: 'center' },
  input: { minHeight: 48, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space.md, fontSize: 16, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
