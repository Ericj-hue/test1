import { useEffect, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Icon } from '@/components/ui/Icon';
import { formatClock, frameDuration, type FrameRecord } from '@/engine';
import { radius, space, tabular, useTheme } from '@/theme';

interface FrameTimerProps {
  frame: FrameRecord;
  over: boolean;
  onToggle: () => void;
}

/** Live frame clock. Tap to pause or carry on. */
export function FrameTimer({ frame, over, onToggle }: FrameTimerProps) {
  const theme = useTheme();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const elapsed = frameDuration(frame, over, now);
  if (elapsed === null) return null;
  const paused = !over && typeof frame.pausedAt === 'number';
  const colour = paused ? theme.accent : theme.text;

  return (
    <Pressable
      onPress={onToggle}
      disabled={over}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={`Frame time ${formatClock(elapsed)}${paused ? ', paused' : ''}`}
      accessibilityHint={paused ? 'Starts the clock again' : 'Pauses the clock'}
      testID="frame-timer"
      style={({ pressed }) => [
        styles.pill,
        { backgroundColor: paused ? theme.accentSoft : theme.surface, borderColor: paused ? theme.accent : theme.border },
        pressed && { opacity: 0.7 },
      ]}>
      <Icon name={paused ? 'play' : 'clock'} size={13} color={colour} />
      <AppText maxFontSizeMultiplier={1} style={[styles.text, tabular, { color: colour }]}>
        {formatClock(elapsed)}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 34,
    paddingHorizontal: space.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  text: { fontSize: 14, fontWeight: '700' },
});
