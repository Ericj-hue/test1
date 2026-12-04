import { useEvent } from 'expo';
import { useVideoPlayer, VideoView, type VideoPlayer } from 'expo-video';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';

import { clock } from '@/engine';
import { playable } from '@/services/media';
import { c, tabular } from '@/theme';
import { Chips, IconBtn, Loading, T } from './ui';

/** The address of a kept video: undefined while loading, null when it is not on this device. */
export function usePlayable(name: string | undefined): string | null | undefined {
  const [u, setU] = useState<{ n?: string; url: string | null } | null>(null);
  useEffect(() => {
    let on = true;
    playable(name).then((url) => on && setU({ n: name, url }), () => on && setU({ n: name, url: null }));
    return () => {
      on = false;
    };
  }, [name]);
  return u && u.n === name ? u.url : undefined;
}

/** Moves the playhead. Players are controlled by assigning to them. */
export function seekTo(p: VideoPlayer, t: number) {
  p.currentTime = t;
}
function setSpeed(p: VideoPlayer, r: number) {
  p.playbackRate = r;
}
export function usePlayer(url: string): VideoPlayer {
  return useVideoPlayer(url, (p) => {
    p.loop = false;
    p.timeUpdateEventInterval = 0.1;
  });
}
export function useClock(p: VideoPlayer): number {
  return useEvent(p, 'timeUpdate', { currentTime: p.currentTime, bufferedPosition: 0, currentLiveTimestamp: null, currentOffsetFromLive: null }).currentTime;
}

/** size: the picture as shown, when known. Phones report the track unrotated, so it wins over the track there. */
export function VideoBox({ player, style, path, overlay, size }: { player: VideoPlayer; style?: StyleProp<ViewStyle>; path?: [number, number, number][]; overlay?: React.ReactNode; size?: { w: number; h: number } }) {
  const t = useClock(player);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [found, setRatio] = useState(9 / 16);
  const ratio = size && Platform.OS !== 'web' ? size.w / size.h : found;
  const { status } = useEvent(player, 'statusChange', { status: player.status });
  useEffect(() => {
    const s = player.addListener('videoTrackChange', ({ videoTrack }) => videoTrack?.size?.height && setRatio(videoTrack.size.width / videoTrack.size.height));
    return () => s.remove();
  }, [player]);
  const shown = path?.filter((p) => p[0] <= t + 0.05) ?? [];
  // Browsers report the picture size on the element itself.
  const host = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const v = (host.current as unknown as HTMLElement | null)?.querySelector('video');
    if (!v) return;
    const read = () => v.videoHeight && setRatio(v.videoWidth / v.videoHeight);
    read();
    v.addEventListener('loadedmetadata', read);
    return () => v.removeEventListener('loadedmetadata', read);
  }, []);
  // The picture is letterboxed inside the view: find where it really is.
  const vh = Math.min(box.h, box.w / ratio);
  const ox = (box.w - vh * ratio) / 2;
  const oy = (box.h - vh) / 2;
  return (
    <View ref={host} style={[{ backgroundColor: '#000', borderRadius: 4, overflow: 'hidden' }, style]} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      <VideoView player={player} style={size || Platform.OS === 'web' ? { position: 'absolute', left: ox, top: oy, width: vh * ratio, height: vh } : { position: 'absolute', inset: 0 }} contentFit="contain" nativeControls={false} allowsPictureInPicture={false} playsInline />
      {shown.length > 1 ? (
        <Svg width={box.w} height={box.h} style={{ position: 'absolute', pointerEvents: 'none' }}>
          <Polyline points={shown.map((p) => `${ox + p[1] * vh},${oy + p[2] * vh}`).join(' ')} fill="none" stroke={c.orange} strokeWidth={3} strokeLinejoin="round" />
          <Circle cx={ox + shown[shown.length - 1][1] * vh} cy={oy + shown[shown.length - 1][2] * vh} r={6} fill={c.orange} stroke="#fff" strokeWidth={2} />
        </Svg>
      ) : null}
      {status === 'loading' ? <View style={{ position: 'absolute', inset: 0, justifyContent: 'center' }}><Loading text="Loading video" /></View> : null}
      {status === 'error' ? <View style={{ position: 'absolute', inset: 0, justifyContent: 'center', padding: 20 }}><T k="small" center>This video cannot be played here. Its format may not be supported.</T></View> : null}
      {overlay}
    </View>
  );
}

export function Controls({ player, onSeek }: { player: VideoPlayer; onSeek?: (t: number) => void }) {
  const t = useClock(player);
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  const [rate, setRate] = useState(1);
  const d = player.duration || 0;
  const seek = (x: number) => {
    const at = Math.max(0, Math.min(d, x));
    seekTo(player, at);
    onSeek?.(at);
  };
  const [w, setW] = useState(1);
  return (
    <View style={{ gap: 6 }}>
      <View
        accessible accessibilityRole="adjustable" accessibilityLabel="Position" accessibilityValue={{ text: `${clock(t)} of ${clock(d)}` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(e) => seek(t + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}
        focusable tabIndex={0} {...(Platform.OS === 'web' ? { onKeyDown: (ev: unknown) => { const e = ev as { key: string; preventDefault(): void }; const s = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (s) { e.preventDefault(); seek(t + s); } } } as object : {})}
        onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: 34, justifyContent: 'center' }}
        onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true} onResponderGrant={(e) => seek((e.nativeEvent.locationX / w) * d)} onResponderMove={(e) => seek((e.nativeEvent.locationX / w) * d)}
      >
        <View style={{ height: 5, backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: 3, pointerEvents: 'none' }}><View style={{ height: 5, width: `${d ? (t / d) * 100 : 0}%`, backgroundColor: c.orange, borderRadius: 3 }} /></View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <IconBtn name="back" label="One frame back" onPress={() => { player.pause(); seek(t - 1 / 30); }} />
        <IconBtn name={isPlaying ? 'pause' : 'play'} label={isPlaying ? 'Pause' : 'Play'} color={c.orange} size={26} onPress={() => { if (isPlaying) player.pause(); else { if (d && t >= d - 0.05) seekTo(player, 0); player.play(); } }} />
        <IconBtn name="next" label="One frame forward" onPress={() => { player.pause(); seek(t + 1 / 30); }} />
        <T k="small" style={[{ flex: 1 }, tabular]}>{t.toFixed(2)} / {d.toFixed(2)} s</T>
        <Chips options={[{ v: 0.25, label: '¼' }, { v: 0.5, label: '½' }, { v: 1, label: '1×' }]} value={rate} onChange={(r) => { setRate(r); setSpeed(player, r); }} />
      </View>
    </View>
  );
}
