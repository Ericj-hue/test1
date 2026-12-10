import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { blend, follow, hasDetail, takePatch, type Frame } from '@/engine/track';
import { c } from '@/theme';
import { Bar, Btn, Field, parseNum, T } from './ui';

const H = 360;
const FPS = 15;

/** The lifter marks the end of the bar; the app follows it frame by frame on this computer. */
export function BarTracker({ url, start, onDone }: { url: string; start: number; onDone: (points: [number, number, number][], plateFrac: number, lost: boolean) => void }) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const video = useRef<HTMLVideoElement | null>(null);
  const [mark, setMark] = useState<{ x: number; y: number } | null>(null);
  const [plate, setPlate] = useState(0.22);
  const [sec, setSec] = useState('8');
  const [prog, setProg] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const stop = useRef(false);

  useEffect(() => {
    const v = document.createElement('video');
    v.muted = true;
    v.playsInline = true;
    v.preload = 'auto';
    v.src = url;
    video.current = v;
    const show = () => {
      const cv = canvas.current;
      if (!cv || !v.videoWidth) return;
      cv.height = H;
      cv.width = Math.round((v.videoWidth / v.videoHeight) * H);
      cv.getContext('2d')?.drawImage(v, 0, 0, cv.width, cv.height);
    };
    v.addEventListener('loadeddata', () => { v.currentTime = start || 0.01; });
    v.addEventListener('seeked', show);
    return () => {
      stop.current = true;
      v.removeAttribute('src');
      v.load();
    };
  }, [url, start]);

  useEffect(() => {
    const cv = canvas.current;
    const v = video.current;
    if (!cv || !v || prog !== null) return;
    const g = cv.getContext('2d');
    if (!g || !v.videoWidth) return;
    g.drawImage(v, 0, 0, cv.width, cv.height);
    if (mark) {
      g.strokeStyle = '#F97316';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(mark.x, mark.y, (plate * H) / 2, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.arc(mark.x, mark.y, 3, 0, Math.PI * 2);
      g.stroke();
    }
  }, [mark, plate, prog]);

  const grey = (): Frame => {
    const cv = canvas.current!;
    const d = cv.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, cv.width, cv.height).data;
    const g = new Float32Array(cv.width * cv.height);
    for (let i = 0; i < g.length; i++) g[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11;
    return { w: cv.width, h: cv.height, g };
  };
  const seek = (t: number) => new Promise<void>((ok) => {
    const v = video.current!;
    const done = () => { v.removeEventListener('seeked', done); ok(); };
    v.addEventListener('seeked', done);
    v.currentTime = t;
  });
  const run = async () => {
    const v = video.current;
    const cv = canvas.current;
    if (!mark || !v || !cv) return;
    stop.current = false;
    setMsg(null);
    setProg(0);
    const draw = () => cv.getContext('2d')!.drawImage(v, 0, 0, cv.width, cv.height);
    await seek(start || 0.01);
    draw();
    const r = Math.max(7, Math.min(20, Math.round((plate * H) / 5)));
    let patch = takePatch(grey(), mark.x, mark.y, r);
    if (!hasDetail(patch)) {
      setProg(null);
      return setMsg('There is too little detail at that point. Pause on a frame where the plate is visible and click its centre.');
    }
    let at = { ...mark };
    let vel = { x: 0, y: 0 };
    const pts: [number, number, number][] = [[start, at.x / H, at.y / H]];
    const end = Math.min(v.duration || 0, start + (parseNum(sec) ?? 8));
    let lost = 0;
    for (let t = start + 1 / FPS; t < end && !stop.current; t += 1 / FPS) {
      await seek(t);
      draw();
      const f = grey();
      let hit = follow(f, patch, { x: at.x + vel.x * 0.7, y: at.y + vel.y * 0.7 }, 18);
      // Dropped frames can make the bar jump: look further away before giving up.
      if (hit.score < 0.6) hit = follow(f, patch, at, 90);
      if (hit.score < 0.45) {
        if (++lost > 6) break;
        continue;
      }
      lost = 0;
      vel = { x: hit.x - at.x, y: hit.y - at.y };
      at = { x: hit.x, y: hit.y };
      if (hit.score > 0.7) patch = blend(patch, takePatch(f, at.x, at.y, r));
      pts.push([Math.round(t * 1000) / 1000, at.x / H, at.y / H]);
      setProg((t - start) / (end - start));
    }
    setProg(null);
    if (stop.current) return;
    if (pts.length < 8) return setMsg('The bar could not be followed. Try a clearer point, such as the end of the sleeve, or a steadier video.');
    onDone(pts, plate, lost > 6);
  };
  return (
    <View style={{ gap: 12 }}>
      <T k="small">Click the end of the bar (the centre of the plate). Then set the circle to the edge of a full-size plate so distances can be estimated.</T>
      <canvas
        ref={canvas}
        onClick={(e) => {
          const b = e.currentTarget.getBoundingClientRect();
          setMark({ x: ((e.clientX - b.left) / b.width) * e.currentTarget.width, y: ((e.clientY - b.top) / b.height) * e.currentTarget.height });
        }}
        style={{ width: '100%', maxHeight: 420, objectFit: 'contain', background: '#000', cursor: 'crosshair', borderRadius: 4 }}
      />
      <input aria-label="Plate size" type="range" min={0.06} max={0.7} step={0.005} value={plate} onChange={(e) => setPlate(Number(e.target.value))} style={{ accentColor: c.orange, width: '100%' }} />
      <Field label="Seconds to follow" numeric value={sec} onChange={setSec} />
      {prog !== null ? <Bar value={prog} height={8} label="Tracking" /> : null}
      {msg ? <T k="small" color={c.warn}>{msg}</T> : null}
      <Btn title={prog !== null ? 'Tracking' : 'Track the bar'} busy={prog !== null} disabled={!mark} onPress={() => void run()} />
    </View>
  );
}
