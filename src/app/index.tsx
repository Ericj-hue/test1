import { router, type Href } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { BALL_IMAGES } from '@/components/game/ballImages';
import { MatchRow } from '@/components/MatchRow';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Avatar, Card, SectionTitle } from '@/components/ui/Controls';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Screen } from '@/components/ui/Screen';
import { ALL_BALLS, careerStats, formatLabel, winRate, type Match } from '@/engine';
import { NATIVE_DRIVER } from '@/hooks/useCloseRequest';
import { finishedMatches, unfinishedMatches, useApp } from '@/store';
import { useAccount } from '@/store/account';
import { gradient, radius, space, tabular, useTheme } from '@/theme';
import { friendlyDate, matchTitle, percent, plural, progressLine } from '@/utils/format';

export default function HomeScreen() {
  const theme = useTheme();
  const matches = useApp((state) => state.matches);
  const profiles = useApp((state) => state.profiles);
  const tournaments = useApp((state) => state.tournaments);
  const user = useAccount((state) => state.user);

  const unfinished = unfinishedMatches({ matches });
  const finished = finishedMatches({ matches });
  const career = careerStats(matches);
  const stars = profiles
    .flatMap((profile) => (career[profile.id] ? [{ profile, stats: career[profile.id] }] : []))
    .sort((a, b) => b.stats.matchesWon - a.stats.matchesWon || b.stats.highestBreak - a.stats.highestBreak)
    .slice(0, 8);
  const all = Object.values(career);
  const running = tournaments.filter((t) => !t.championId);

  return (
    <Screen hideBack hero>
      <View style={styles.hero}>
        <View style={styles.balls}>
          {ALL_BALLS.map((ball, index) => (
            <FloatingBall key={ball} index={index}>
              <Image source={BALL_IMAGES[ball]} style={styles.ball} />
            </FloatingBall>
          ))}
        </View>
        <AppText style={[styles.kicker, { color: theme.accent }]}>PROFESSIONAL</AppText>
        <AppText style={styles.logo} accessibilityRole="header" accessibilityLabel="Snooker Scoreboard">
          SNOOKER
        </AppText>
        <View style={styles.underline}>
          <View style={[styles.line, gradient(`linear-gradient(90deg, transparent, ${theme.accent})`)]} />
          <AppText style={[styles.sub, { color: theme.textDim }]}>SCOREBOARD</AppText>
          <View style={[styles.line, gradient(`linear-gradient(90deg, ${theme.accent}, transparent)`)]} />
        </View>
        <AppText tone="dim" center>
          {user ? `Welcome, ${user.name}` : 'Free, offline scoring for 2 to 10 players'}
        </AppText>
      </View>

      <NewMatchButton />

      {unfinished.length > 0 ? (
        <View style={styles.section}>
          <SectionTitle>{unfinished.length === 1 ? 'Match in progress' : 'Matches in progress'}</SectionTitle>
          {unfinished.slice(0, 2).map((match) => (
            <ResumeCard key={match.id} match={match} />
          ))}
          {unfinished.length > 2 ? (
            <Button label={`See all ${unfinished.length} unfinished matches`} variant="ghost" size="sm" onPress={() => router.push('/history')} />
          ) : null}
        </View>
      ) : null}

      {all.length > 0 ? (
        <Pressable onPress={() => router.push('/stats')} accessibilityRole="button" accessibilityLabel="Statistics" testID="home-dashboard">
          <Card style={styles.dashboard}>
            <Figure label="Matches" value={finished.length} />
            <Figure label="High break" value={Math.max(0, ...all.map((s) => s.highestBreak))} />
            <Figure label="Centuries" value={all.reduce((sum, s) => sum + s.centuries, 0)} />
            <Figure label="Maximums" value={all.reduce((sum, s) => sum + s.maximums, 0)} />
          </Card>
        </Pressable>
      ) : null}

      {stars.length > 0 ? (
        <View style={styles.section}>
          <SectionTitle>Top players</SectionTitle>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cards} style={styles.bleed}>
            {stars.map(({ profile, stats }, index) => (
              <Pressable
                key={profile.id}
                onPress={() => router.push({ pathname: '/player/[id]', params: { id: profile.id } })}
                accessibilityRole="button"
                accessibilityLabel={`${profile.name}, ${stats.matchesWon} wins`}
                style={({ pressed }) => pressed && styles.pressed}>
                <Card style={[styles.playerCard, index === 0 && { borderColor: theme.accent }]}>
                  {index === 0 ? <View style={styles.crown}><Icon name="award" size={16} color={theme.accent} /></View> : null}
                  <Avatar name={profile.name} colour={profile.colour} size={52} />
                  <AppText variant="strong" numberOfLines={1}>{profile.name}</AppText>
                  <AppText variant="caption" tone="muted" style={tabular}>
                    {plural(stats.matchesWon, 'win')} · {percent(winRate(stats))}
                  </AppText>
                  <AppText variant="caption" tone="accent" style={tabular}>HB {stats.highestBreak}</AppText>
                </Card>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}

      <View style={styles.grid}>
        <Tile icon="award" title="Tournaments" detail={running.length > 0 ? `${running.length} running` : 'Cups, leagues'} href="/tournaments" testID="home-tournaments" />
        <Tile icon="clock" title="History" detail={finished.length > 0 ? plural(finished.length, 'match', 'matches') : 'No matches yet'} href="/history" testID="home-history" />
        <Tile icon="users" title="Players" detail={profiles.length > 0 ? plural(profiles.length, 'player') : 'Add players'} href="/players" testID="home-players" />
        <Tile icon="stats" title="Statistics" detail="Breaks and wins" href="/stats" testID="home-stats" />
        <Tile icon="target" title="Badges" detail="Achievements" href="/achievements" testID="home-achievements" />
        <Tile icon="book" title="Rules" detail="Quick reference" href="/rules" testID="home-rules" />
        {user ? <Tile icon="user" title="Account" detail={user.name} href="/account" testID="home-account" /> : null}
        <Tile icon="settings" title="Settings" detail="Look, sound, data" href="/settings" testID="home-settings" />
      </View>

      {finished.length > 0 ? (
        <View style={styles.section}>
          <SectionTitle>Latest results</SectionTitle>
          {finished.slice(0, 2).map((match) => (
            <MatchRow key={match.id} match={match} />
          ))}
        </View>
      ) : null}

      <AppText variant="caption" tone="muted" center>
        {user ? 'Matches are saved on this device and backed up to your account.' : 'No account, no adverts, no subscription. Everything stays on this device.'}
      </AppText>
    </Screen>
  );
}

function FloatingBall({ index, children }: { index: number; children: ReactNode }) {
  const animation = useApp((s) => s.settings.animation);
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (animation !== 'full') {
      value.setValue(0);
      return undefined;
    }
    const step = (toValue: number) =>
      Animated.timing(value, { toValue, duration: 1900, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE_DRIVER });
    const loop = Animated.loop(Animated.sequence([step(1), step(0)]));
    const timer = setTimeout(() => loop.start(), index * 210);
    return () => {
      clearTimeout(timer);
      loop.stop();
    };
  }, [animation, index, value]);
  return (
    <Animated.View style={{ transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [0, -7] }) }] }}>
      {children}
    </Animated.View>
  );
}

/** The main button, with a light that sweeps across the gold. */
function NewMatchButton() {
  const animation = useApp((s) => s.settings.animation);
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (animation === 'off') return undefined;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(2600),
        Animated.timing(value, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE_DRIVER }),
        Animated.timing(value, { toValue: 0, duration: 0, useNativeDriver: NATIVE_DRIVER }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [animation, value]);
  return (
    <View style={styles.newMatch}>
      <Button label="New match" icon="plus" variant="primary" size="lg" style={styles.newMatchButton} onPress={() => router.push('/new-match')} testID="new-match" />
      <View style={styles.sweepClip}>
        <Animated.View
          style={[
            styles.sweep,
            gradient('linear-gradient(90deg, transparent, rgba(255,255,255,0.65), transparent)'),
            { transform: [{ translateX: value.interpolate({ inputRange: [0, 1], outputRange: [-140, 620] }) }, { rotate: '18deg' }] },
          ]}
        />
      </View>
    </View>
  );
}

function Figure({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.figure}>
      <AppText style={[styles.figureValue, tabular]} tone="accent">{value}</AppText>
      <AppText variant="label" tone="muted" style={styles.figureLabel} numberOfLines={1}>{label}</AppText>
    </View>
  );
}

function ResumeCard({ match }: { match: Match }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/game/[id]', params: { id: match.id } })}
      accessibilityRole="button"
      accessibilityLabel={`Resume ${matchTitle(match.config)}`}
      testID={`resume-${match.id}`}
      style={({ pressed }) => pressed && styles.pressed}>
      <Card style={[styles.resume, { borderColor: theme.accent }]}>
        <View style={styles.flex}>
          <AppText variant="heading" numberOfLines={1}>{matchTitle(match.config)}</AppText>
          <AppText variant="caption" tone="dim" numberOfLines={1}>{progressLine(match)}</AppText>
          <AppText variant="caption" tone="muted" numberOfLines={1}>
            {formatLabel(match.config.bestOf)} · {friendlyDate(match.updatedAt)}
          </AppText>
        </View>
        <View style={[styles.resumeButton, { backgroundColor: theme.accent }, gradient(theme.metal)]}>
          <Icon name="play" size={18} color={theme.onAccent} />
          <AppText style={[styles.resumeText, { color: theme.onAccent }]}>Resume</AppText>
        </View>
      </Card>
    </Pressable>
  );
}

function Tile({ icon, title, detail, href, testID }: { icon: IconName; title: string; detail: string; href: Href; testID: string }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => router.push(href)}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${detail}`}
      testID={testID}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
      <Card style={styles.tileCard}>
        <View style={[styles.tileIcon, { backgroundColor: theme.accentSoft, borderColor: theme.accent }]}>
          <Icon name={icon} size={19} color={theme.accent} />
        </View>
        <View style={styles.tileText}>
          <AppText variant="strong" numberOfLines={1}>{title}</AppText>
          <AppText variant="caption" tone="muted" numberOfLines={1}>{detail}</AppText>
        </View>
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  hero: { alignItems: 'center', gap: 4, paddingTop: space.xl, paddingBottom: space.md },
  balls: { flexDirection: 'row', gap: 5, marginBottom: space.lg },
  ball: { width: 38, height: 38 },
  kicker: { fontSize: 11, fontWeight: '800', letterSpacing: 6 },
  logo: { fontSize: 50, lineHeight: 56, fontWeight: '900', letterSpacing: 4, textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 14, textShadowOffset: { width: 0, height: 4 } },
  underline: { flexDirection: 'row', alignItems: 'center', gap: 12, alignSelf: 'stretch', justifyContent: 'center', marginBottom: space.sm },
  line: { height: 1.5, width: 70 },
  sub: { fontSize: 14, fontWeight: '700', letterSpacing: 7 },
  newMatch: { justifyContent: 'center' },
  newMatchButton: { minHeight: 62, borderRadius: radius.lg },
  sweepClip: { ...StyleSheet.absoluteFill, borderRadius: radius.lg, overflow: 'hidden', pointerEvents: 'none' },
  sweep: { position: 'absolute', top: -30, bottom: -30, width: 60 },
  section: { gap: space.sm },
  dashboard: { flexDirection: 'row', paddingVertical: space.md, paddingHorizontal: space.sm },
  figure: { flex: 1, alignItems: 'center' },
  figureValue: { fontSize: 26, lineHeight: 32, fontWeight: '900' },
  figureLabel: { fontSize: 10 },
  bleed: { marginHorizontal: -space.lg },
  cards: { gap: space.sm, paddingHorizontal: space.lg, paddingBottom: 6 },
  playerCard: { width: 124, alignItems: 'center', gap: 4, padding: space.md },
  crown: { position: 'absolute', top: 8, right: 8 },
  resume: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  resumeButton: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: radius.pill, paddingHorizontal: 14, minHeight: 40 },
  resumeText: { fontWeight: '800', fontSize: 15 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  tile: { flexGrow: 1, flexBasis: '45%' },
  tileCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, minHeight: 68 },
  tileIcon: { width: 34, height: 34, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  tileText: { flex: 1, gap: 1 },
  pressed: { opacity: 0.78, transform: [{ scale: 0.98 }] },
});
