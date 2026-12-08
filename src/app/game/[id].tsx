import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Celebration, type CelebrationInfo } from '@/components/fx/Celebration';
import { ballPadHeight, BallPad } from '@/components/game/BallPad';
import { FrameSummary, RespotPrompt } from '@/components/game/FrameOverlays';
import {
  CorrectSheet,
  EndFrameSheet,
  FreeBallSheet,
  MenuSheet,
  StatsSheet,
  StrikerSheet,
  type MenuAction,
} from '@/components/game/GameSheets';
import { FrameTimer } from '@/components/game/FrameTimer';
import { ShotHistory } from '@/components/game/ShotHistory';
import { Table3D, tableHeight } from '@/components/game/Table3D';
import { Scoreboard, scoreboardHeight } from '@/components/game/Scoreboard';
import { TablePanel } from '@/components/game/TablePanel';
import { AppText } from '@/components/ui/AppText';
import { Button, IconButton } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/Controls';
import { useConfirm } from '@/components/ui/Dialog';
import { goBack, Screen } from '@/components/ui/Screen';
import { useToast } from '@/components/ui/Toast';
import {
  canRedo,
  canRemoveLastShot,
  canUndo,
  currentFrame,
  describeEvent,
  formatLabel,
  leadersOf,
  minimumFoulPenalty,
  freeBallValue,
  liveState,
  matchStanding,
  playerName,
  type FrameEvent,
  type FrameState,
  type Match,
} from '@/engine';
import { feedback } from '@/services/feedback';
import { app, appStore, useApp } from '@/store';
import { MAX_CONTENT_WIDTH, space } from '@/theme';

type SheetName = 'menu' | 'correct' | 'endFrame' | 'striker' | 'freeBall' | 'stats';

/** Height of the row of foul buttons. */
const FOUL_ROW = 56;

export default function GameRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const match = useApp((state) => state.matches.find((m) => m.id === id));

  if (!match) {
    return (
      <Screen title="Match">
        <EmptyState
          icon="alert"
          title="Match not found"
          message="This match is no longer saved on this device."
          action={<Button label="Back to home" variant="primary" onPress={() => router.replace('/')} />}
        />
      </Screen>
    );
  }
  if (match.status === 'finished') {
    return <Redirect href={{ pathname: '/match/[id]', params: { id: match.id } }} />;
  }
  return <Game match={match} />;
}

/** Keeps the screen on while a frame is being scored. Failures are harmless and ignored. */
function KeepAwake() {
  useEffect(() => {
    const tag = 'snooker-scoring';
    let active = false;
    let cancelled = false;
    activateKeepAwakeAsync(tag)
      .then(() => {
        active = true;
        if (cancelled) void deactivateKeepAwake(tag).catch(() => {});
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (active) void deactivateKeepAwake(tag).catch(() => {});
    };
  }, []);
  return null;
}

function Game({ match }: { match: Match }) {
  const toast = useToast();
  const confirm = useConfirm();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const keepAwake = useApp((state) => state.settings.keepAwake);
  const [sheet, setSheet] = useState<SheetName | null>(null);
  const [boardSpace, setBoardSpace] = useState<number | null>(null);
  // The scoring area fills the screen; the shot history is below it.
  const [viewport, setViewport] = useState<number | null>(null);
  const [party, setParty] = useState<CelebrationInfo | null>(null);
  const partyKey = useRef(1);
  const endParty = useCallback(() => setParty(null), []);
  const quiet = useApp((state) => state.settings.animation === 'off');
  const showTable = useApp((state) => state.settings.showTable && state.settings.graphics !== 'low');

  // The clock runs while this screen is open, even with the phone locked.
  const matchId = match.id;
  useEffect(() => {
    app().setPaused(matchId, false);
    return () => app().setPaused(matchId, true);
  }, [matchId]);

  const { config } = match;
  const frame = currentFrame(match);
  const state = liveState(match);
  if (!frame || !state) return null;

  const standing = matchStanding(match);
  const playerCount = config.players.length;
  const contentWidth = Math.min(window.width, MAX_CONTENT_WIDTH) - space.lg * 2;

  // Use the big two-row ball pad whenever the whole scoreboard still fits above it.
  const available = window.height - insets.top - insets.bottom;
  const fixedHeight = 52 + 132 + 44 + 60 + FOUL_ROW + space.md * 6;
  const compact = available - fixedHeight - ballPadHeight(contentWidth, false) < scoreboardHeight(playerCount);

  const strikerName = playerName(config, state.strikerId);
  const inPlay = state.phase !== 'over' && state.phase !== 'respot';

  const celebrate = (kind: CelebrationInfo['kind'], heading: string, name: string) =>
    setParty({ key: partyKey.current++, kind, title: heading, name });

  /** Sounds, vibration and celebrations for what just happened. */
  const announce = (event: FrameEvent, before: FrameState, after: FrameState) => {
    if (event.type === 'pot' || event.type === 'freeBallPot') {
      feedback.pot();
      const gained = after.stats[before.strikerId].pointsFromPots - before.stats[before.strikerId].pointsFromPots;
      const total = before.currentBreak + gained;
      const crossed = (target: number) => before.currentBreak < target && total >= target;
      if (after.maximumBy && !before.maximumBy) {
        feedback.milestone();
        celebrate('maximum', 'MAXIMUM', `${total} · ${strikerName}`);
        if (quiet) toast.show({ message: `MAXIMUM BREAK! ${strikerName} makes ${total}`, tone: 'celebrate', duration: 5000 });
      } else if (crossed(100)) {
        feedback.milestone();
        celebrate('century', 'CENTURY', `${total} · ${strikerName}`);
        if (quiet) toast.show({ message: `Century break for ${strikerName}!`, tone: 'celebrate', duration: 3500 });
      } else if (crossed(50)) {
        feedback.milestone();
        celebrate('fifty', '50 BREAK', strikerName);
        if (quiet) toast.show({ message: `${strikerName} passes 50`, tone: 'celebrate' });
      }
    } else if (event.type === 'endTurn') {
      feedback.endTurn();
    } else if (event.type === 'foul') {
      feedback.foul();
    } else {
      feedback.tap();
    }
    if (after.phase === 'over' && before.phase !== 'over') {
      feedback.frameWon();
      if (!after.maximumBy || before.maximumBy) celebrate('frame', 'FRAME', playerName(config, after.winnerId));
    }
  };

  const record = (event: FrameEvent): boolean => {
    const result = app().record(match.id, event);
    if (!result.ok) {
      feedback.blocked();
      toast.show({ message: result.error, tone: 'warning' });
      return false;
    }
    const updated = appStore.getState().matches.find((m) => m.id === match.id);
    const after = updated ? liveState(updated) : null;
    if (after) announce(event, state, after);
    return true;
  };

  /** One tap: the foul points go to every other player and the next player comes in. */
  const quickFoul = (penalty: number) =>
    record({
      type: 'foul',
      kind: 'other',
      penalty,
      ballInvolved: null,
      declaredOn: null,
      redsLost: 0,
      freeBall: false,
      after: 'next',
      recipientId: null,
      toAll: true,
    });

  /** Ends the frame: the player with the most points wins it. */
  const finishFrame = async () => {
    const top = leadersOf(state, config);
    if (top.length !== 1) {
      toast.show({ message: 'The scores are level. Choose who wins the frame.', tone: 'warning' });
      setSheet('endFrame');
      return;
    }
    const winner = playerName(config, top[0]);
    const confirmed = await confirm({
      title: `Finish frame ${frame.number}?`,
      message: `${winner} wins the frame with ${state.stats[top[0]].points} points.`,
      confirmLabel: 'Finish frame',
    });
    if (confirmed) record({ type: 'concede', winnerId: top[0], finished: true });
  };

  const undo = () => {
    if (!canUndo(match)) return;
    const last = frame.events[frame.events.length - 1];
    app().undo(match.id);
    feedback.undo();
    const updated = appStore.getState().matches.find((m) => m.id === match.id);
    const restored = updated ? liveState(updated) : null;
    toast.show({ message: `Undone: ${describeEvent(last, config, restored?.strikerId ?? state.strikerId)}` });
  };

  const removeLastEntry = () => {
    if (!canRemoveLastShot(match)) return;
    app().removeLastShot(match.id);
    feedback.undo();
  };

  const redo = () => {
    if (!canRedo(match)) return;
    app().redo(match.id);
    feedback.tap();
    toast.show({ message: 'Redone' });
  };

  const endMatch = async () => {
    const hasFrames = standing.framesCompleted > 0;
    const confirmed = await confirm({
      title: 'End the match now?',
      message: hasFrames
        ? 'Completed frames are kept and the match is filed in your history. A frame still in progress is not counted.'
        : 'No frame has been completed yet, so this match will be discarded.',
      confirmLabel: 'End match',
      destructive: true,
    });
    if (!confirmed) return;
    app().finishMatch(match.id);
    if (hasFrames) router.replace({ pathname: '/match/[id]', params: { id: match.id } });
    else router.replace('/');
  };

  const restart = async () => {
    const confirmed = await confirm({
      title: 'Restart this frame?',
      message: `Everything scored in frame ${frame.number} will be cleared. Frames already won are kept.`,
      confirmLabel: 'Restart frame',
      destructive: true,
    });
    if (!confirmed) return;
    app().restartFrame(match.id);
    toast.show({ message: `Frame ${frame.number} restarted` });
  };

  const onMenu = (action: MenuAction) => {
    setSheet(null);
    switch (action) {
      case 'freeBall':
        record({ type: 'setFreeBall', value: !state.freeBall });
        break;
      case 'correct':
      case 'striker':
      case 'stats':
      case 'endFrame':
        setSheet(action);
        break;
      case 'restartFrame':
        void restart();
        break;
      case 'redo':
        redo();
        break;
      case 'broadcast':
        router.push({ pathname: '/broadcast/[id]', params: { id: match.id } });
        break;
      case 'saveExit':
        goBack();
        break;
      case 'endMatch':
        void endMatch();
        break;
    }
  };

  const toggleClock = () => {
    const pausing = typeof frame.pausedAt !== 'number';
    app().setPaused(match.id, pausing);
    feedback.tap();
    toast.show({ message: pausing ? 'Clock paused. It restarts when you score or tap it.' : 'Clock running' });
  };

  const finish = () => {
    app().finishMatch(match.id);
    router.replace({ pathname: '/match/[id]', params: { id: match.id } });
  };

  const nextFrame = (breakerId: string) => {
    const result = app().nextFrame(match.id, breakerId);
    if (!result.ok) toast.show({ message: result.error, tone: 'warning' });
  };

  const title = config.bestOf > 1 ? `Frame ${frame.number} of ${config.bestOf}` : 'Single frame';
  const subtitle =
    playerCount > 2
      ? 'Fouls to all other players'
      : config.bestOf > 1
        ? `${formatLabel(config.bestOf)} · first to ${standing.target}`
        : 'Standard rules';

  // The scoreboard grows into whatever height is left above the controls.
  const estimatedSpace = available - fixedHeight - ballPadHeight(contentWidth, compact);
  const room = (boardSpace ?? estimatedSpace) - space.xs - space.md;
  // The 3D table appears only when every player's card still fits above it.
  const tableRoom = tableHeight(contentWidth) + space.sm;
  const withTable = showTable && room - tableRoom >= scoreboardHeight(playerCount);
  const boardHeight = withTable ? room - tableRoom : room;

  return (
    <Screen
      title={title}
      subtitle={subtitle}
      scroll={false}
      right={
        <>
          <FrameTimer frame={frame} over={state.phase === 'over'} onToggle={toggleClock} />
          <IconButton name="more" label="Frame menu" onPress={() => setSheet('menu')} testID="open-menu" />
        </>
      }>
      {keepAwake ? <KeepAwake /> : null}

      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.page}
        onLayout={(event) => setViewport(Math.round(event.nativeEvent.layout.height))}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled
        testID="game-scroll">
      <View style={[styles.body, viewport ? { height: viewport } : styles.flex]}>
        <View style={styles.top} onLayout={(event) => setBoardSpace(Math.round(event.nativeEvent.layout.height))}>
          <ScrollView
            style={styles.boardScroll}
            contentContainerStyle={styles.boardContent}
            nestedScrollEnabled
            showsVerticalScrollIndicator={false}>
            <Scoreboard config={config} state={state} wins={standing.wins} width={contentWidth} maxHeight={boardHeight} />
            {withTable ? (
              <View style={styles.table}>
                <Table3D key={frame.number} state={state} width={contentWidth} />
              </View>
            ) : null}
          </ScrollView>
        </View>

        <View style={styles.bottom}>
          <TablePanel config={config} state={state} width={contentWidth} />

          <View style={styles.status}>
            {state.freeBall ? (
              <Button
                label={`Free ball potted  +${freeBallValue(state)}`}
                icon="bolt"
                size="sm"
                variant="primary"
                onPress={() => setSheet('freeBall')}
                testID="free-ball"
              />
            ) : inPlay ? (
              <Button label="Finish frame" icon="flag" size="sm" onPress={() => void finishFrame()} testID="finish-frame" />
            ) : null}
          </View>

          <BallPad
            config={config}
            state={state}
            width={contentWidth}
            compact={compact}
            onPot={(ball) => record({ type: 'pot', ball, manual: true })}
          />

          <View style={[styles.actions, { width: contentWidth }]}>
            <View style={[styles.side, styles.pair]}>
              <IconButton name="undo" label="Undo" filled onPress={undo} disabled={!canUndo(match)} testID="undo" />
              <IconButton name="restart" label="Redo" filled onPress={redo} disabled={!canRedo(match)} testID="redo" />
            </View>
            <Button
              label="End turn"
              icon="endTurn"
              size="lg"
              variant="primary"
              onPress={() => record({ type: 'endTurn' })}
              disabled={!inPlay}
              style={styles.main}
              accessibilityHint="The player missed or played safe"
              testID="end-turn"
            />
          </View>

          <View style={[styles.fouls, { width: contentWidth }]} accessibilityLabel="Foul">
            <AppText variant="label" tone="muted" style={styles.foulLabel}>
              Foul
            </AppText>
            {[4, 5, 6, 7].map((penalty) => (
              <Button
                key={penalty}
                label={String(penalty)}
                size="lg"
                variant="danger"
                onPress={() => quickFoul(penalty)}
                // A match saved in the colours may need a higher minimum.
                disabled={!inPlay || penalty < minimumFoulPenalty(state)}
                accessibilityHint={`Foul: ${penalty} points to the other players, next player comes in`}
                style={styles.foul}
                testID={`foul-${penalty}`}
              />
            ))}
          </View>
        </View>
      </View>
      <View style={styles.history}>
        <ShotHistory match={match} canRemove={canRemoveLastShot(match)} onRemoveLast={removeLastEntry} />
      </View>
      </ScrollView>

      <Celebration info={party} onDone={endParty} />
      <MenuSheet visible={sheet === 'menu'} config={config} state={state} onClose={() => setSheet(null)} onAction={onMenu} />
      <CorrectSheet
        visible={sheet === 'correct'}
        config={config}
        state={state}
        onClose={() => setSheet(null)}
        onSubmit={(events) => {
          let ok = true;
          for (const event of events) ok = record(event) && ok;
          if (ok) {
            setSheet(null);
            toast.show({ message: 'Scores corrected' });
          }
        }}
      />
      <EndFrameSheet
        visible={sheet === 'endFrame'}
        config={config}
        state={state}
        onClose={() => setSheet(null)}
        onSubmit={(winnerId) => {
          if (record({ type: 'concede', winnerId })) setSheet(null);
        }}
      />
      <StrikerSheet
        visible={sheet === 'striker'}
        config={config}
        state={state}
        onClose={() => setSheet(null)}
        onSubmit={(playerId) => {
          if (record({ type: 'setStriker', playerId })) setSheet(null);
        }}
      />
      <FreeBallSheet
        visible={sheet === 'freeBall'}
        state={state}
        onClose={() => setSheet(null)}
        onSubmit={(nominated) => {
          if (record({ type: 'freeBallPot', nominated })) setSheet(null);
        }}
      />
      <StatsSheet visible={sheet === 'stats'} match={match} state={state} onClose={() => setSheet(null)} />

      {state.phase === 'over' && sheet === null ? (
        <FrameSummary match={match} state={state} onUndo={undo} onNextFrame={nextFrame} onFinish={finish} />
      ) : null}
      {state.phase === 'respot' && sheet === null ? (
        <RespotPrompt
          config={config}
          state={state}
          onChoose={(playerId) => record({ type: 'respotBlack', firstPlayerId: playerId })}
          onUndo={undo}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  page: { flexGrow: 1 },
  history: { width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center', paddingHorizontal: space.lg },
  body: { alignItems: 'center', paddingHorizontal: space.lg, paddingBottom: space.md },
  top: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', minHeight: 60 },
  boardScroll: { flexGrow: 0, alignSelf: 'stretch' },
  boardContent: { alignItems: 'center', paddingTop: space.xs, paddingBottom: space.md },
  bottom: { alignItems: 'center', gap: space.md },
  status: { height: 44, alignItems: 'center', justifyContent: 'center', alignSelf: 'stretch' },
  actions: { flexDirection: 'row', gap: space.sm },
  side: { flex: 1 },
  pair: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  table: { marginTop: space.sm },
  main: { flex: 1.4 },
  fouls: { flexDirection: 'row', alignItems: 'center', gap: space.sm, height: FOUL_ROW },
  foulLabel: { width: 44 },
  foul: { flex: 1 },
});
