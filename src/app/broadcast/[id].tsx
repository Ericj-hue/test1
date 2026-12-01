import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Backdrop } from '@/components/fx/Backdrop';
import { BallButton, MiniBall } from '@/components/game/Ball';
import { useCountUp } from '@/components/game/CountUp';
import { FrameTimer } from '@/components/game/FrameTimer';
import { Table3D, tableHeight } from '@/components/game/Table3D';
import { AppText } from '@/components/ui/AppText';
import { IconButton } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/Controls';
import { goBack, Screen } from '@/components/ui/Screen';
import { useToast } from '@/components/ui/Toast';
import { ALL_BALLS, allAvailability, currentFrame, formatLabel, frameLead, liveState, matchStanding, playerName, pointsRemaining, rankedPlayers, type FrameEvent } from '@/engine';
import { feedback } from '@/services/feedback';
import { app, useApp } from '@/store';
import { gradient, radius, space, tabular, useTheme } from '@/theme';

/** A landscape TV-style scoreboard. On an upright phone it is turned on its side. */
export default function BroadcastScreen() {
  const theme = useTheme();
  const toast = useToast();
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const match = useApp((s) => s.matches.find((m) => m.id === id));
  const [controls, setControls] = useState(true);
  const state = match ? liveState(match) : null;
  const frame = match ? currentFrame(match) : null;

  if (!match || !state || !frame) {
    return (
      <Screen title="Broadcast">
        <EmptyState icon="screen" title="No live match" message="Broadcast mode shows a match that is being played." />
      </Screen>
    );
  }

  const upright = window.height > window.width;
  const width = upright ? window.height : window.width;
  const height = upright ? window.width : window.height;
  const { config } = match;
  const standing = matchStanding(match);
  const lead = frameLead(state, config);
  const over = state.phase === 'over';
  const striker = playerName(config, state.strikerId);
  const two = config.players.length === 2;
  const availability = allAvailability(state, config);
  const order = two ? config.players.map((p) => p.id) : rankedPlayers(state, config).slice(0, 5);

  const record = (event: FrameEvent) => {
    const result = app().record(match.id, event);
    if (!result.ok) toast.show({ message: result.error, tone: 'warning' });
    else if (event.type === 'pot') feedback.pot();
    else feedback.endTurn();
  };

  const bar = controls ? 56 : 0;
  const tableWidth = Math.min(width * 0.6, (height - 150 - bar) / (tableHeight(1000) / 1000));

  return (
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
      <Backdrop />
      <Pressable
        accessibilityLabel="Show or hide the controls"
        onPress={() => setControls(!controls)}
        style={[
          styles.stage,
          { width, height, padding: space.md, paddingLeft: space.md + (upright ? insets.top : insets.left), paddingRight: space.md + (upright ? insets.bottom : insets.right) },
          upright && { transform: [{ translateX: (window.width - width) / 2 }, { translateY: (window.height - height) / 2 }, { rotate: '90deg' }] },
        ]}>
        <View style={styles.top}>
          <AppText style={[styles.live, { color: '#FFFFFF' }]}>LIVE</AppText>
          <AppText style={styles.event} numberOfLines={1}>
            {formatLabel(config.bestOf).toUpperCase()}
            {config.bestOf > 1 ? `  ·  FRAME ${frame.number}` : ''}
          </AppText>
          <FrameTimer frame={frame} over={over} onToggle={() => app().setPaused(match.id, typeof frame.pausedAt !== 'number')} />
          <IconButton name="close" label="Leave broadcast mode" onPress={goBack} testID="broadcast-close" />
        </View>

        <View style={styles.middle}>
          {tableWidth > 200 ? <Table3D key={frame.number} state={state} width={tableWidth} totalReds={config.totalReds} /> : null}
          <View style={styles.side}>
            <Fact label={over ? 'Winner' : 'At the table'} value={over ? playerName(config, state.winnerId) : striker} />
            <Fact label="Break" value={state.currentBreak} big />
            <View style={styles.trail}>
              {state.breakBalls.slice(-14).map((ball, i) => (
                <MiniBall key={i} ball={ball} size={13} />
              ))}
            </View>
            <Fact label="Remaining" value={pointsRemaining(state)} />
            <Fact label="Lead" value={lead.leaderId ? `${playerName(config, lead.leaderId)} +${lead.margin}` : 'Level'} />
          </View>
        </View>

        <View style={[styles.strap, { borderColor: theme.accent }, gradient('linear-gradient(180deg, #23211B 0%, #0B0B0B 60%, #14110A 100%)')]}>
          {order.map((pid, index) => (
            <Side
              key={pid}
              name={playerName(config, pid)}
              score={state.stats[pid].points}
              frames={config.bestOf > 1 ? standing.wins[pid] : null}
              active={!over && state.strikerId === pid}
              reverse={two && index === 1}
            />
          ))}
        </View>

        {controls && !over && state.phase !== 'respot' ? (
          <View style={styles.controls}>
            {ALL_BALLS.map((ball) => (
              <BallButton key={ball} ball={ball} size={40} availability={availability[ball]} onPress={() => record({ type: 'pot', ball })} onBlockedPress={feedback.blocked} />
            ))}
            <IconButton name="endTurn" label="End turn" filled onPress={() => record({ type: 'endTurn' })} testID="broadcast-end-turn" />
            <IconButton name="undo" label="Undo" filled onPress={() => app().undo(match.id)} />
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}

function Fact({ label, value, big }: { label: string; value: string | number; big?: boolean }) {
  return (
    <View>
      <AppText variant="label" tone="muted" style={styles.factLabel}>{label}</AppText>
      <AppText numberOfLines={1} tone={big ? 'accent' : 'default'} style={[tabular, big ? styles.factBig : styles.factValue]}>{value}</AppText>
    </View>
  );
}

function Side({ name, score, frames, active, reverse }: { name: string; score: number; frames: number | null; active: boolean; reverse: boolean }) {
  const theme = useTheme();
  const shown = useCountUp(score);
  return (
    <View style={[styles.player, reverse && styles.reverse, active && { backgroundColor: theme.accentSoft }]}>
      {active ? <MiniBall ball="cue" size={12} /> : <View style={styles.gap} />}
      <AppText style={styles.playerName} numberOfLines={1}>{name.toUpperCase()}</AppText>
      {frames !== null ? <AppText style={[styles.frames, tabular, { color: theme.accent }]}>({frames})</AppText> : null}
      <AppText style={[styles.score, tabular]}>{shown}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },
  stage: { position: 'absolute', left: 0, top: 0, gap: space.sm },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md, height: 40 },
  live: { backgroundColor: '#C8102E', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 5, fontWeight: '900', fontSize: 12, letterSpacing: 2, overflow: 'hidden' },
  event: { flex: 1, fontWeight: '800', letterSpacing: 2, fontSize: 14 },
  middle: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.lg },
  side: { flex: 1, gap: 4 },
  trail: { flexDirection: 'row', flexWrap: 'wrap', gap: 3, minHeight: 14 },
  factLabel: { fontSize: 10 },
  factValue: { fontSize: 16, fontWeight: '800' },
  factBig: { fontSize: 40, lineHeight: 44, fontWeight: '900' },
  strap: { flexDirection: 'row', borderWidth: 1.5, borderRadius: radius.md, overflow: 'hidden', minHeight: 58, backgroundColor: '#0B0B0B' },
  player: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: space.md },
  reverse: { flexDirection: 'row-reverse' },
  gap: { width: 12 },
  playerName: { flex: 1, color: '#FFFFFF', fontWeight: '800', letterSpacing: 1, fontSize: 16 },
  frames: { fontWeight: '800', fontSize: 16 },
  score: { color: '#FFFFFF', fontWeight: '900', fontSize: 34, lineHeight: 40 },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14, height: 48 },
});
