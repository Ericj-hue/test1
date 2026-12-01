/** Sound and vibration. Both can be turned off, and neither can ever interrupt logging. */
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

import { get } from '@/store';

const FILES = {
  set: require('../../assets/sounds/set.wav'),
  rest: require('../../assets/sounds/rest.wav'),
  record: require('../../assets/sounds/record.wav'),
  level: require('../../assets/sounds/level.wav'),
} as const;
const players: Partial<Record<keyof typeof FILES, AudioPlayer>> = {};
let ready = false;

export function sound(name: keyof typeof FILES) {
  const p = get().db.prefs.me;
  if (!p.sound) return;
  try {
    if (!ready) {
      ready = true;
      // Keeps the lifter's own music playing.
      void setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
    }
    const a = (players[name] ??= createAudioPlayer(FILES[name]));
    a.volume = p.volume / 100;
    void Promise.resolve(a.seekTo(0)).catch(() => {});
    a.play();
  } catch {
    // Sound is optional.
  }
}
export function haptic(kind: 'light' | 'medium' | 'heavy' | 'success') {
  if (!get().db.prefs.me.haptics) return;
  try {
    if (Platform.OS === 'web') navigator.vibrate?.({ light: 8, medium: 18, heavy: 32, success: [14, 50, 24] }[kind]);
    else if (kind === 'success') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    else void Haptics.impactAsync({ light: Haptics.ImpactFeedbackStyle.Light, medium: Haptics.ImpactFeedbackStyle.Medium, heavy: Haptics.ImpactFeedbackStyle.Heavy }[kind]).catch(() => {});
  } catch {
    // Vibration is optional.
  }
}
