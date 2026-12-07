import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { SectionTitle } from '@/components/ui/Controls';
import { BALL_NAMES, matchHistory, playerName, type HistoryEntry, type Match } from '@/engine';
import { BALL_PAINT, radius, space, tabular, useTheme } from '@/theme';

const PAGE = 60;
const DOT = 40;

/** Clock time of a shot: 02:13:29. */
function clock(at: number | null): string {
  if (at === null) return '';
  const d = new Date(at);
  return [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':');
}

function title(entry: HistoryEntry): string {
  if (entry.kind === 'foul') return 'Foul';
  const name = entry.ball ? BALL_NAMES[entry.ball] : 'Ball';
  return entry.kind === 'freeBall' ? `Free ball (${name.toLowerCase()})` : `${name} ball`;
}

interface ShotHistoryProps {
  match: Match;
  canRemove: boolean;
  onRemoveLast: () => void;
}

/** Every ball and foul of the match, newest first, on a vertical timeline. */
export function ShotHistory({ match, canRemove, onRemoveLast }: ShotHistoryProps) {
  const theme = useTheme();
  const [shown, setShown] = useState(PAGE);
  const entries = matchHistory(match.config, match.frames);
  const visible = entries.slice(0, shown);
  const severalFrames = match.frames.length > 1;

  return (
    <View style={styles.root} testID="shot-history">
      <Button label="Remove last entry" icon="undo" onPress={onRemoveLast} disabled={!canRemove} testID="remove-last" />
      <SectionTitle right={<AppText variant="caption" tone="muted">{entries.length}</AppText>}>History</SectionTitle>

      {entries.length === 0 ? (
        <AppText tone="muted" variant="caption">
          Every ball and foul appears here as it is recorded.
        </AppText>
      ) : null}

      <View>
        {visible.map((entry, index) => {
          const newFrame = severalFrames && (index === 0 || visible[index - 1].frameNumber !== entry.frameNumber);
          const name = playerName(match.config, entry.playerId);
          const foul = entry.kind === 'foul';
          const paint = entry.ball && !foul ? BALL_PAINT[entry.ball] : null;
          const fill = foul ? theme.danger : (paint?.base ?? theme.accent);
          const ink = foul ? theme.onDanger : (paint?.ink ?? theme.onAccent);
          const last = index === visible.length - 1;
          const to = entry.recipientIds.map((id) => playerName(match.config, id)).join(', ');
          return (
            <View key={entry.key}>
              {newFrame ? (
                <AppText variant="label" tone="accent" style={styles.frame}>
                  Frame {entry.frameNumber}
                </AppText>
              ) : null}
              <View
                style={styles.row}
                accessible
                accessibilityLabel={`${title(entry)}, ${entry.points} ${entry.points === 1 ? 'point' : 'points'}, ${name}${foul && to ? `, to ${to}` : ''}, ${clock(entry.at)}`}
                testID={`history-${index}`}>
                <View style={styles.rail}>
                  {/* The timeline joins each entry to the one below it. */}
                  {!last ? <View style={[styles.line, { backgroundColor: theme.borderStrong }]} /> : null}
                  <View style={[styles.dot, { backgroundColor: fill, borderColor: theme.borderStrong }]}>
                    <AppText style={[styles.initial, { color: ink }]} maxFontSizeMultiplier={1}>
                      {name.trim().charAt(0).toUpperCase() || '?'}
                    </AppText>
                    <View style={[styles.badge, { backgroundColor: theme.surfaceSolid, borderColor: fill }]}>
                      <AppText style={[styles.badgeText, tabular, { color: theme.text }]} maxFontSizeMultiplier={1}>
                        {entry.points}
                      </AppText>
                    </View>
                  </View>
                </View>
                <View style={styles.text}>
                  <AppText variant="strong" numberOfLines={1}>
                    {title(entry).toUpperCase()} ({entry.points})
                  </AppText>
                  <AppText variant="caption" tone="dim" numberOfLines={1}>
                    {name}
                    {foul && to ? ` · ${entry.points} to ${to}` : ''}
                  </AppText>
                </View>
                <AppText variant="caption" tone="muted" style={tabular}>
                  {clock(entry.at)}
                </AppText>
              </View>
            </View>
          );
        })}
      </View>

      {entries.length > shown ? (
        <Button label={`Show older (${entries.length - shown})`} size="sm" variant="ghost" onPress={() => setShown(shown + PAGE)} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.md, paddingTop: space.md, paddingBottom: space.xl },
  frame: { marginTop: space.sm, marginBottom: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 58 },
  rail: { width: DOT, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  line: { position: 'absolute', top: '50%', bottom: -8, width: 2, borderRadius: 1 },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  initial: { fontSize: 16, fontWeight: '800' },
  badge: {
    position: 'absolute',
    right: -7,
    bottom: -5,
    minWidth: 20,
    height: 20,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 11, fontWeight: '800' },
  text: { flex: 1, gap: 1 },
});
