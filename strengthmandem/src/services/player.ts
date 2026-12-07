/** Player commands kept outside components (expo-video players are mutable native objects). */
import type { VideoPlayer } from 'expo-video';

export function seekPlayer(player: VideoPlayer, seconds: number): void {
  player.pause();
  player.currentTime = seconds;
}

export function setPlaybackRate(player: VideoPlayer, rate: number): void {
  player.playbackRate = rate;
}

export function configurePlayer(player: VideoPlayer): void {
  player.loop = false;
  player.muted = true;
  player.timeUpdateEventInterval = 1 / 30;
}
