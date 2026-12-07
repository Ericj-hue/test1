import { StyleSheet, View } from 'react-native';

import { type BallId, type FrameState, type MatchConfig } from '@/engine';

import { BallButton } from './Ball';

interface BallPadProps {
  config: MatchConfig;
  state: FrameState;
  width: number;
  /** One row of seven smaller balls, for crowded screens. */
  compact: boolean;
  /** A ball was tapped: its points go to the player at the table. */
  onPot: (ball: BallId) => void;
}

const TOP_ROW: BallId[] = ['red', 'yellow', 'green', 'brown'];
const BOTTOM_ROW: BallId[] = ['blue', 'pink', 'black'];
const SINGLE_ROW: BallId[] = [...TOP_ROW, ...BOTTOM_ROW];

const ROW_GAP = 12;

export function ballSize(width: number, compact: boolean): number {
  if (compact) return Math.max(36, Math.min(54, Math.floor((width - 6 * 6) / 7)));
  return Math.max(48, Math.min(74, Math.floor((width - 3 * 14) / 4)));
}

export function ballPadHeight(width: number, compact: boolean): number {
  const size = ballSize(width, compact);
  return compact ? size : size * 2 + ROW_GAP;
}

/**
 * The seven balls. Tap any ball, in any order and as often as needed, to add
 * its points to the player at the table. Nothing is counted down.
 */
export function BallPad({ state, width, compact, onPot }: BallPadProps) {
  const size = ballSize(width, compact);
  const inPlay = state.phase !== 'over' && state.phase !== 'respot';

  const renderBall = (ball: BallId) => (
    <BallButton
      key={ball}
      ball={ball}
      size={size}
      availability={inPlay ? 'on' : 'gone'}
      onPress={() => onPot(ball)}
      onBlockedPress={() => undefined}
    />
  );

  if (compact) {
    return <View style={[styles.row, { width, gap: 6 }]}>{SINGLE_ROW.map(renderBall)}</View>;
  }
  return (
    <View style={[styles.pad, { width }]}>
      <View style={[styles.row, { gap: 14 }]}>{TOP_ROW.map(renderBall)}</View>
      <View style={[styles.row, { gap: 14 }]}>{BOTTOM_ROW.map(renderBall)}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { gap: ROW_GAP, alignItems: 'center' },
  row: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
});
