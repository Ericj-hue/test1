import { useEventListener } from 'expo';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { goBack } from '@/components/nav';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Line, Path, Polyline, Rect, Text as SvgText } from 'react-native-svg';

import { BarPathPlot } from '@/components/charts';
import { Icon } from '@/components/Icon';
import { Badge, Button, Chips, ConfidenceBadge, EmptyState, EstimateTag, Expandable, Field, IconButton, Metric, MetricRow, Note, NumberField, Panel, Row, Screen, Segmented, T, Table } from '@/components/ui';
import { exerciseName, getExercise, STICKING_REGIONS } from '@/data/exercises';
import { useUnits } from '@/hooks/useUnits';
import { formatDate } from '@/lib/dates';
import { uid } from '@/lib/id';
import type { AngleMeasure, RepMarks, VideoAnalysis } from '@/lib/types';
import { angleFromPoints, barPathSummary, metersPerUnit, pointsBetween, repMetrics, setSummary } from '@/lib/video';
import { alertMsg, confirmMsg } from '@/services/dialog';
import { deleteStoredVideo } from '@/services/files';
import { configurePlayer, seekPlayer, setPlaybackRate } from '@/services/player';
import { tapPoint } from '@/components/tap';
import { useStore } from '@/store';
import { color, space } from '@/theme';

type Tool = 'none' | 'bar' | 'calibrate' | 'joint' | 'segment';
type Overlay = 'original' | 'path' | 'angles' | 'combined';

const JOINT_LABELS = ['Knee', 'Hip', 'Ankle', 'Elbow', 'Shoulder'];
const SEGMENT_LABELS = ['Trunk inclination', 'Shin angle', 'Forearm angle'];

export default function VideoWorkspace() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const analysis = useStore((s) => s.analyses.find((a) => a.id === id));
  if (!analysis) return <Screen back title="Analysis"><EmptyState icon="video" title="Analysis not found" body="It may have been deleted." /></Screen>;
  return <Workspace a={analysis} />;
}

function Workspace({ a }: { a: VideoAnalysis }) {
  const saveAnalysis = useStore((s) => s.saveAnalysis);
  const removeAnalysis = useStore((s) => s.deleteAnalysis);
  const saveSession = useStore((s) => s.saveSession);
  const u = useUnits();
  const update = (patch: Partial<VideoAnalysis>) => saveAnalysis({ ...useStore.getState().analyses.find((x) => x.id === a.id)!, ...patch });

  const player = useVideoPlayer(a.uri, configurePlayer);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(a.durationS ?? 0);
  const [rate, setRate] = useState('1');
  const [status, setStatus] = useState<string>('loading');
  const [detectedFps, setDetectedFps] = useState<number | null>(null);

  useEventListener(player, 'timeUpdate', ({ currentTime }) => setTime(currentTime));
  useEventListener(player, 'playingChange', ({ isPlaying }) => setPlaying(isPlaying));
  useEventListener(player, 'statusChange', ({ status: s }) => setStatus(s));
  useEventListener(player, 'sourceLoad', ({ duration: d, availableVideoTracks }) => {
    if (d > 0) setDuration(d);
    const track = availableVideoTracks[0];
    const patch: Partial<VideoAnalysis> = {};
    if (d > 0 && !a.durationS) patch.durationS = d;
    if (track?.size?.width && !a.width) Object.assign(patch, { width: track.size.width, height: track.size.height });
    if (track?.frameRate) setDetectedFps(Math.round(track.frameRate));
    if (Object.keys(patch).length) update(patch);
  });

  const frame = 1 / a.fps;
  const seek = (t: number) => {
    const clamped = Math.max(a.trimStart ?? 0, Math.min(t, a.trimEnd ?? (duration || t)));
    seekPlayer(player, clamped);
    setTime(clamped);
  };

  const [tool, setTool] = useState<Tool>('none');
  const [overlay, setOverlay] = useState<Overlay>('combined');
  const [pending, setPending] = useState<{ x: number; y: number }[]>([]);
  const [angleLabel, setAngleLabel] = useState('Knee');
  const [autoAdvance, setAutoAdvance] = useState('3');
  const [calibMeters, setCalibMeters] = useState<number | undefined>(45);
  const [view, setView] = useState({ w: 0, h: 0 });
  const [repStage, setRepStage] = useState<{ start?: number; bottom?: number }>({});
  const [note, setNote] = useState('');

  const aspect = a.width && a.height ? a.width / a.height : 9 / 16;
  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    const maxH = 460;
    const h = Math.min(w / aspect, maxH);
    setView({ w: h * aspect, h });
  };

  const onTap = (x: number, y: number) => {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !view.w) return;
    const p = { x: x / view.w, y: y / view.w };
    if (tool === 'bar') {
      const t = Math.round(time * a.fps) / a.fps;
      const path = a.barPath.filter((q) => Math.abs(q.t - t) > frame / 2);
      update({ barPath: [...path, { t, ...p }].sort((m, n) => m.t - n.t) });
      const adv = parseInt(autoAdvance, 10);
      if (adv > 0) seek(t + adv * frame);
    } else if (tool === 'calibrate') {
      const next = [...pending, p];
      if (next.length === 2) {
        const length = Math.hypot(next[0].x - next[1].x, next[0].y - next[1].y);
        if (calibMeters && length > 0) update({ calibration: { length, meters: calibMeters / 100, label: `${calibMeters} cm reference` } });
        setPending([]);
        setTool('none');
      } else setPending(next);
    } else if (tool === 'joint' || tool === 'segment') {
      const need = tool === 'joint' ? 3 : 2;
      const next = [...pending, p];
      if (next.length === need) {
        const m: AngleMeasure = { id: uid('ang_'), t: time, label: angleLabel, points: next, degrees: angleFromPoints(next) };
        update({ angles: [...a.angles, m] });
        setPending([]);
      } else setPending(next);
    }
  };

  const markRep = () => {
    const t = time;
    if (repStage.start == null) setRepStage({ start: t });
    else if (repStage.bottom == null) setRepStage({ ...repStage, bottom: t });
    else {
      const rep: RepMarks = { id: uid('r_'), start: repStage.start, bottom: repStage.bottom, end: t };
      if (!(rep.start < rep.bottom && rep.bottom < rep.end)) {
        alertMsg('Marks out of order', 'Mark start, then bottom (or turnaround), then end, moving forward through the video.');
        setRepStage({});
        return;
      }
      update({ reps: [...a.reps, rep].sort((m, n) => m.start - n.start) });
      setRepStage({});
    }
  };
  const repLabel = repStage.start == null ? 'Mark rep start' : repStage.bottom == null ? 'Mark bottom / turnaround' : 'Mark rep end (lockout)';

  const metrics = repMetrics(a);
  const summary = setSummary(metrics);
  const path = barPathSummary(a);
  const scale = metersPerUnit(a);
  const family = getExercise(a.exerciseId)?.family;
  const showPath = overlay === 'path' || overlay === 'combined';
  const showAngles = overlay === 'angles' || overlay === 'combined';
  const visibleAngles = a.angles.filter((m) => Math.abs(m.t - time) <= frame * 1.5);
  const trail = a.barPath.filter((q) => q.t <= time + frame / 2);

  const saveToSession = () => {
    const v = metrics.map((m) => m.meanVelocity).filter((x): x is number => x != null);
    saveSession({
      id: uid('s_'),
      date: a.createdAt,
      title: `${exerciseName(a.exerciseId)} (video)`,
      exercises: [{ id: uid('e_'), exerciseId: a.exerciseId, sets: [{ id: uid('x_'), weight: a.weightKg ?? 0, reps: metrics.length, repVelocities: v.length === metrics.length && v.length ? v : undefined, velocitySource: metrics.some((m) => m.romSource === 'tracked') ? 'video-tracking' : 'video-timing' }] }],
    });
    alertMsg('Saved to training log', v.length === metrics.length ? 'The set and its estimated rep velocities were added.' : 'The set was added. Velocities were left out because not every rep has one.');
  };

  const onDelete = () =>
    confirmMsg('Delete analysis?', 'The video and all marks will be removed from this device.', () => {
      deleteStoredVideo(a.uri);
      removeAnalysis(a.id);
      goBack('/analyze');
    });

  return (
    <Screen back label={`${formatDate(a.createdAt, 'long')} · ${a.angle} view · ${a.fps} fps`} title={`${exerciseName(a.exerciseId)}${a.weightKg ? ` · ${u.w(a.weightKg)}` : ''}`}
      right={<IconButton icon="share" label="Report" onPress={() => router.push(`/report?analysis=${a.id}` as Href)} />}>
      {/* ------------------------------------------------ video + overlay */}
      <View onLayout={onLayout} style={{ width: '100%', alignItems: 'center' }}>
        <View style={{ width: view.w || '100%', height: view.h || 300, backgroundColor: '#000', borderRadius: 8, overflow: 'hidden' }}>
          <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls={false} />
          {view.w > 0 && (
            <Svg width={view.w} height={view.h} style={StyleSheet.absoluteFill} pointerEvents="none">
              {showPath && trail.length > 1 && <Polyline points={trail.map((q) => `${q.x * view.w},${q.y * view.w}`).join(' ')} stroke={color.cyan} strokeWidth={2.5} fill="none" />}
              {showPath && trail.map((q, i) => <Circle key={i} cx={q.x * view.w} cy={q.y * view.w} r={Math.abs(q.t - time) < frame ? 6 : 2.5} fill={Math.abs(q.t - time) < frame ? color.warning : color.cyan} />)}
              {showAngles && visibleAngles.map((m) => <AngleOverlay key={m.id} m={m} w={view.w} />)}
              {a.calibration && tool === 'calibrate' && <SvgText x={8} y={18} fill={color.ice} fontSize={12}>Current calibration will be replaced</SvgText>}
              {pending.map((q, i) => <Circle key={i} cx={q.x * view.w} cy={q.y * view.w} r={5} fill={color.warning} />)}
              {pending.length >= 2 && <Polyline points={pending.map((q) => `${q.x * view.w},${q.y * view.w}`).join(' ')} stroke={color.warning} strokeWidth={2} fill="none" />}
              {tool !== 'none' && <Rect x={1} y={1} width={view.w - 2} height={view.h - 2} stroke={color.warning} strokeWidth={2} fill="none" />}
            </Svg>
          )}
          {tool !== 'none' && (
            <Pressable accessibilityLabel="Tap on the video to place a point" style={StyleSheet.absoluteFill} onPress={(e) => onTap(...tapPoint(e))} />
          )}
          {status === 'error' && (
            <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', padding: 20 }]}>
              <T v="small" style={{ textAlign: 'center' }}>The video could not be loaded. On the web, imported videos are only available until the page is reloaded.</T>
            </View>
          )}
        </View>
      </View>

      {/* ------------------------------------------------ transport */}
      <Timeline time={time} duration={duration} reps={a.reps} trim={[a.trimStart, a.trimEnd]} observations={a.observations.map((o) => o.t)} onSeek={seek} />
      <Row style={{ justifyContent: 'space-between' }}>
        <T v="mono">{`${time.toFixed(3)} s · frame ${Math.round(time * a.fps)}`}</T>
        <Row gap={2}>
          <IconButton icon="step-back" label="Previous frame" onPress={() => seek(time - frame)} />
          <Pressable accessibilityRole="button" accessibilityLabel={playing ? 'Pause' : 'Play'} onPress={() => (playing ? player.pause() : player.play())} style={styles.play}>
            <Icon name={playing ? 'pause' : 'play'} size={20} tint={color.obsidian} />
          </Pressable>
          <IconButton icon="step-forward" label="Next frame" onPress={() => seek(time + frame)} />
        </Row>
        <View style={{ width: 120 }}>
          <Segmented options={[{ value: '0.25', label: '¼×' }, { value: '0.5', label: '½×' }, { value: '1', label: '1×' }]} value={rate} onChange={(r) => { setRate(r); setPlaybackRate(player, parseFloat(r)); }} />
        </View>
      </Row>
      {detectedFps && Math.abs(detectedFps - a.fps) > 2 && (
        <Note tone="warning">{`The file reports ${detectedFps} fps but this analysis uses ${a.fps} fps.`}<Button small variant="secondary" title={`Use ${detectedFps} fps`} onPress={() => update({ fps: detectedFps })} /></Note>
      )}

      <Segmented<Overlay> label="View" options={[{ value: 'original', label: 'Original' }, { value: 'path', label: 'Bar path' }, { value: 'angles', label: 'Angles' }, { value: 'combined', label: 'Combined' }]} value={overlay} onChange={setOverlay} />

      {/* ------------------------------------------------ tools */}
      <Panel label="Measurement tools">
        <Segmented<Tool>
          options={[{ value: 'none', label: 'Play' }, { value: 'bar', label: 'Track bar' }, { value: 'calibrate', label: 'Calibrate' }, { value: 'joint', label: 'Joint' }, { value: 'segment', label: 'Segment' }]}
          value={tool}
          onChange={(t) => { setTool(t); setPending([]); player.pause(); }}
        />
        {tool === 'none' && <T v="small">Choose a tool, then tap on the paused video. Every measurement is placed by you and is a 2D estimate in the camera plane.</T>}
        {tool === 'bar' && (
          <>
            <T v="small">Tap the centre of the bar end (plate sleeve). After each tap the video moves forward so you can track a whole rep quickly.</T>
            <Segmented label="Advance after tap (frames)" options={['0', '1', '2', '3', '5'].map((v) => ({ value: v, label: v }))} value={autoAdvance} onChange={setAutoAdvance} />
            <Row>
              <Badge text={`${a.barPath.length} points`} />
              <Button small variant="secondary" title="Undo last" onPress={() => update({ barPath: a.barPath.filter((q) => q.t !== Math.max(...a.barPath.map((x) => x.t))) })} disabled={!a.barPath.length} />
              <Button small variant="ghost" title="Clear" onPress={() => confirmMsg('Clear bar path?', 'All tracked points will be removed.', () => update({ barPath: [] }))} disabled={!a.barPath.length} />
            </Row>
          </>
        )}
        {tool === 'calibrate' && (
          <>
            <T v="small">Tap the top and bottom edge of a reference object in the same plane as the bar (a standard competition plate is 45 cm). This converts screen distance to metres.</T>
            <NumberField label="Reference size" unit="cm" value={calibMeters} onChange={setCalibMeters} />
            <T v="small">{`${pending.length}/2 points placed`}</T>
          </>
        )}
        {(tool === 'joint' || tool === 'segment') && (
          <>
            <Chips options={(tool === 'joint' ? JOINT_LABELS : SEGMENT_LABELS).map((l) => ({ value: l, label: l }))} selected={[angleLabel]} onToggle={setAngleLabel} />
            <T v="small">{tool === 'joint' ? `Tap three points: segment end, joint (vertex), other segment end. ${pending.length}/3` : `Tap two points along the segment (e.g. hip then shoulder). Angle is from vertical. ${pending.length}/2`}</T>
          </>
        )}
        <Row wrap>
          {a.calibration ? <Badge text={`Calibrated: ${a.calibration.label}`} tone={color.success} /> : <Badge text="Not calibrated" tone={color.warning} />}
        </Row>
      </Panel>

      {/* ------------------------------------------------ reps */}
      <Panel label="Rep segmentation" title={`${a.reps.length} reps marked`}>
        <T v="small">Automatic rep detection needs a pose model (not installed). Mark each rep yourself: start, bottom (or turnaround), end.</T>
        <Button title={repLabel} icon="flag" onPress={markRep} />
        {repStage.start != null && <Button small variant="ghost" title="Cancel current rep" onPress={() => setRepStage({})} />}
        {a.reps.map((r, i) => (
          <RepRow key={r.id} rep={r} index={i} time={time}
            onSeek={seek}
            onChange={(patch) => update({ reps: a.reps.map((x) => (x.id === r.id ? { ...x, ...patch } : x)) })}
            onRemove={() => update({ reps: a.reps.filter((x) => x.id !== r.id) })} />
        ))}
        <Row>
          <Button small variant="secondary" title="Set trim start here" onPress={() => update({ trimStart: time })} />
          <Button small variant="secondary" title="Set trim end here" onPress={() => update({ trimEnd: time })} />
          {(a.trimStart != null || a.trimEnd != null) && <Button small variant="ghost" title="Reset trim" onPress={() => update({ trimStart: undefined, trimEnd: undefined })} />}
        </Row>
      </Panel>

      {/* ------------------------------------------------ results */}
      <Panel label="Rep-by-rep analysis">
        {metrics.length ? (
          <>
            <Table
              head={['Rep', 'Total s', 'Ecc s', 'Con s', 'ROM cm', 'Mean v', 'Peak v', 'Power W']}
              rows={metrics.map((m) => [m.index + 1, m.duration.toFixed(2), m.eccentric.toFixed(2), m.concentric.toFixed(2), m.romM ? (m.romM * 100).toFixed(1) : '—', m.meanVelocity ? m.meanVelocity.toFixed(2) : '—', m.peakVelocity ? m.peakVelocity.toFixed(2) : '—', m.power ? m.power.toFixed(0) : '—'])}
            />
            <Row wrap>
              <EstimateTag kind="2d" />
              <T v="small" style={{ flex: 1 }}>Velocity = bar travel ÷ concentric time. Power = load × g × mean velocity (gravity only; under-states true power).</T>
            </Row>
            {metrics.map((m) => (
              <Row key={m.index} gap={space.sm} style={{ alignItems: 'flex-start' }}>
                <T v="label" style={{ width: 40 }}>{`Rep ${m.index + 1}`}</T>
                <View style={{ flex: 1, gap: 4 }}>
                  <ConfidenceBadge level={m.confidence.level} />
                  {m.velocityError != null && <T v="small">{`Timing uncertainty ±${(m.velocityError * 100).toFixed(1)}% from ${a.fps} fps`}</T>}
                  {m.confidence.reasons.map((r) => <T key={r} v="small">{r}</T>)}
                </View>
              </Row>
            ))}
            <MetricRow>
              <Metric small label="Velocity loss" value={summary.velocityLoss != null ? summary.velocityLoss.toFixed(0) : '—'} unit="%" />
              <Metric small label="Con. time variation" value={summary.durationCv != null ? summary.durationCv.toFixed(0) : '—'} unit="%" />
              <Metric small label="Last vs first rep" value={summary.firstVsLast ? `${summary.firstVsLast.concentricChange >= 0 ? '+' : ''}${summary.firstVsLast.concentricChange.toFixed(0)}` : '—'} unit="% con. time" />
            </MetricRow>
            {a.reps.some((r) => r.romM == null) && !scale && <Note tone="limit">Enter ROM per rep or calibrate and track the bar to estimate velocity.</Note>}
          </>
        ) : (
          <T v="small">Mark at least one rep to see durations and velocity.</T>
        )}
      </Panel>

      <Panel label="Barbell tracking" title="Bar path">
        <BarPathPlot scale={scale} paths={a.reps.length ? a.reps.map((r, i) => ({ name: `Rep ${i + 1}`, points: pointsBetween(a.barPath, r.start, r.end) })).filter((p) => p.points.length) : [{ name: 'All', points: a.barPath }]} />
        <MetricRow>
          <Metric small label="Horizontal" value={path.horizontalM != null ? (path.horizontalM * 100).toFixed(1) : '—'} unit="cm" />
          <Metric small label="Vertical" value={path.verticalM != null ? (path.verticalM * 100).toFixed(1) : '—'} unit="cm" />
          <Metric small label="Travel" value={path.travelM != null ? (path.travelM * 100).toFixed(1) : '—'} unit="cm" />
          <Metric small label="Points" value={String(path.points)} />
        </MetricRow>
        {!path.calibrated && <Note tone="limit">Not calibrated: the path shape is shown, but distances in centimetres need a calibration.</Note>}
        <Expandable title="Measurement method & limits">
          <T v="small">You place each bar point by hand on a video frame. Error comes from tap precision (a few pixels), lens distortion near the edges, the bar moving toward or away from the camera, and calibration placed at a different depth from the bar. Film from the side, level with the bar, with the phone still.</T>
        </Expandable>
      </Panel>

      <Panel label="Joint & segment angles">
        {a.angles.length ? (
          <Table
            head={['#', 'Measure', 'Time s', 'Angle °']}
            rows={a.angles.map((m, i) => [i + 1, m.label, m.t.toFixed(2), Number.isFinite(m.degrees) ? m.degrees.toFixed(1) : '—'])}
          />
        ) : (
          <T v="small">No angles measured. Use the Joint or Segment tool at key frames (e.g. bottom position).</T>
        )}
        {a.angles.length > 0 && <Button small variant="ghost" title="Remove last angle" onPress={() => update({ angles: a.angles.slice(0, -1) })} />}
        <Note tone="limit">2D angles from one camera are projections. They are reliable only when the limb moves in the camera plane, and are not internal joint mechanics.</Note>
      </Panel>

      <Panel label="Observations">
        {family && (
          <Chips
            label="Sticking region (where the bar slowed most)"
            options={STICKING_REGIONS[family].map((r) => ({ value: r, label: r }))}
            selected={a.stickingRegion ? [a.stickingRegion] : []}
            onToggle={(r) => update({ stickingRegion: a.stickingRegion === r ? undefined : r })}
          />
        )}
        <Field label={`Note at ${time.toFixed(2)} s`} value={note} onChangeText={setNote} placeholder="e.g. hips rise early on rep 4" />
        <Button small variant="secondary" title="Add note at this frame" disabled={!note.trim()} onPress={() => { update({ observations: [...a.observations, { id: uid('o_'), t: time, text: note.trim() }] }); setNote(''); }} />
        {[...a.observations].sort((m, n) => m.t - n.t).map((o) => (
          <Row key={o.id}>
            <Pressable accessibilityRole="button" onPress={() => seek(o.t)} style={{ flex: 1 }}>
              <T v="small" style={{ color: color.ice }}>{`${o.t.toFixed(2)} s — open frame`}</T>
              <T v="body">{o.text}</T>
            </Pressable>
            <IconButton icon="close" size={14} label="Delete note" tint={color.textMuted} onPress={() => update({ observations: a.observations.filter((x) => x.id !== o.id) })} />
          </Row>
        ))}
      </Panel>

      <Panel label="Automated analysis">
        <T v="small">Automatic pose estimation (skeleton overlay), barbell detection and rep detection need on-device computer-vision models such as MediaPipe Pose or a YOLO-based bar detector, running in a development build. They are not installed, so StrengthMandem does not show any automatic skeleton or detections. All measurements above come from the points you place.</T>
      </Panel>

      <Row>
        <Button title="Report" icon="share" onPress={() => router.push(`/report?analysis=${a.id}` as Href)} style={{ flex: 1 }} />
        <Button variant="secondary" title="Compare" onPress={() => router.push(`/video/compare?a=${a.id}` as Href)} style={{ flex: 1 }} />
      </Row>
      <Button variant="secondary" title="Save set to training log" disabled={!metrics.length} onPress={saveToSession} />
      <Field label="Analysis notes" value={a.notes ?? ''} onChangeText={(notes) => update({ notes })} multiline />
      <Button variant="danger" title="Delete analysis" icon="trash" onPress={onDelete} />
    </Screen>
  );
}

function AngleOverlay({ m, w }: { m: AngleMeasure; w: number }) {
  const pts = m.points.map((p) => ({ x: p.x * w, y: p.y * w }));
  const anchor = pts.length === 3 ? pts[1] : pts[0];
  return (
    <G>
      <Polyline points={pts.map((p) => `${p.x},${p.y}`).join(' ')} stroke={color.violet} strokeWidth={2.5} fill="none" />
      {pts.length === 2 && <Line x1={pts[0].x} y1={pts[0].y} x2={pts[0].x} y2={pts[0].y - 60} stroke={color.violet} strokeDasharray="4 4" />}
      {pts.map((p, i) => <Circle key={i} cx={p.x} cy={p.y} r={4} fill={i === 1 && pts.length === 3 ? color.danger : color.violet} />)}
      <Rect x={anchor.x + 8} y={anchor.y - 22} width={92} height={18} rx={3} fill="rgba(7,9,12,0.8)" />
      <SvgText x={anchor.x + 12} y={anchor.y - 9} fill={color.text} fontSize={11} fontWeight="bold">{`${m.label} ${m.degrees.toFixed(0)}°`}</SvgText>
    </G>
  );
}

function Timeline({ time, duration, reps, trim, observations, onSeek }: { time: number; duration: number; reps: RepMarks[]; trim: [number?, number?]; observations: number[]; onSeek: (t: number) => void }) {
  const [w, setW] = useState(0);
  const d = duration || 1;
  const x = (t: number) => (t / d) * w;
  return (
    <Pressable
      accessibilityRole="adjustable"
      accessibilityLabel="Video timeline"
      accessibilityValue={{ min: 0, max: Math.round(d * 100) / 100, now: Math.round(time * 100) / 100, text: `${time.toFixed(2)} of ${d.toFixed(2)} seconds` }}
      aria-valuemin={0}
      aria-valuemax={Math.round(d * 100) / 100}
      aria-valuenow={Math.round(time * 100) / 100}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onSeek(Math.min(d, Math.max(0, time + (e.nativeEvent.actionName === 'increment' ? 0.1 : -0.1))))}
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      onPress={(e) => {
        const [tx] = tapPoint(e);
        if (Number.isFinite(tx) && w > 0) onSeek((tx / w) * d);
      }}
      style={{ height: 40, justifyContent: 'center' }}>
      {w > 0 && (
        <Svg width={w} height={40} pointerEvents="none">
          <Rect x={0} y={16} width={w} height={8} rx={4} fill={color.graphiteRaised} />
          {trim[0] != null && <Rect x={0} y={16} width={x(trim[0])} height={8} fill="rgba(0,0,0,0.6)" />}
          {trim[1] != null && <Rect x={x(trim[1])} y={16} width={w - x(trim[1])} height={8} fill="rgba(0,0,0,0.6)" />}
          {reps.map((r, i) => (
            <G key={r.id}>
              <Rect x={x(r.start)} y={14} width={Math.max(2, x(r.bottom) - x(r.start))} height={12} fill={color.blue} opacity={0.7} />
              <Rect x={x(r.bottom)} y={14} width={Math.max(2, x(r.end) - x(r.bottom))} height={12} fill={color.cyan} opacity={0.85} />
              <SvgText x={x(r.start) + 2} y={10} fontSize={9} fill={color.textDim}>{`R${i + 1}`}</SvgText>
            </G>
          ))}
          {observations.map((t, i) => <Path key={i} d={`M${x(t) - 4},36 L${x(t) + 4},36 L${x(t)},30 Z`} fill={color.ice} />)}
          <Line x1={x(time)} x2={x(time)} y1={8} y2={32} stroke={color.warning} strokeWidth={2} />
        </Svg>
      )}
    </Pressable>
  );
}

function RepRow({ rep, index, time, onSeek, onChange, onRemove }: { rep: RepMarks; index: number; time: number; onSeek: (t: number) => void; onChange: (p: Partial<RepMarks>) => void; onRemove: () => void }) {
  const [open, setOpen] = useState(false);
  const set = (k: 'start' | 'bottom' | 'end') => {
    const next = { ...rep, [k]: time };
    if (next.start < next.bottom && next.bottom < next.end) onChange({ [k]: time });
    else alertMsg('Not saved', 'Start must be before bottom, and bottom before end.');
  };
  return (
    <View style={{ gap: space.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.line, paddingTop: space.sm }}>
      <Row>
        <Pressable onPress={() => setOpen(!open)} style={{ flex: 1 }} accessibilityRole="button">
          <T v="heading" style={{ fontSize: 14 }}>{`Rep ${index + 1}`}</T>
          <T v="small">{`${rep.start.toFixed(2)} → ${rep.bottom.toFixed(2)} → ${rep.end.toFixed(2)} s${rep.romM ? ` · ROM ${(rep.romM * 100).toFixed(0)} cm` : ''}`}</T>
        </Pressable>
        <IconButton icon="play" size={14} label={`Go to rep ${index + 1}`} onPress={() => onSeek(rep.start)} />
        <IconButton icon="close" size={14} label={`Delete rep ${index + 1}`} tint={color.textMuted} onPress={onRemove} />
      </Row>
      {open && (
        <View style={{ gap: space.sm }}>
          <T v="small">Adjust a boundary to the current frame:</T>
          <Row wrap gap={space.sm}>
            <Button small variant="secondary" title="Start" onPress={() => set('start')} />
            <Button small variant="secondary" title="Bottom" onPress={() => set('bottom')} />
            <Button small variant="secondary" title="End" onPress={() => set('end')} />
          </Row>
          <NumberField label="Concentric range of motion (entered)" unit="cm" value={rep.romM ? Math.round(rep.romM * 1000) / 10 : undefined} onChange={(v) => onChange({ romM: v ? v / 100 : undefined, romSource: v ? 'entered' : undefined })} hint="Leave empty to use the tracked bar path." />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  play: { width: 46, height: 46, borderRadius: 23, backgroundColor: color.cyan, alignItems: 'center', justifyContent: 'center' },
});
