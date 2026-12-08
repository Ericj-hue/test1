import * as ImagePicker from 'expo-image-picker';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';

import { ExercisePicker } from '@/components/ExercisePicker';
import { Button, ListRow, Note, NumberField, Panel, Screen, Segmented, T } from '@/components/ui';
import { exerciseName } from '@/data/exercises';
import { useUnits } from '@/hooks/useUnits';
import { uid } from '@/lib/id';
import type { CameraAngle } from '@/lib/types';
import { storeVideoPrivately } from '@/services/files';
import { useStore } from '@/store';
import { color, space } from '@/theme';

interface Picked {
  uri: string;
  width?: number;
  height?: number;
  durationS?: number;
}

export default function NewAnalysis() {
  const settings = useStore((s) => s.settings);
  const save = useStore((s) => s.saveAnalysis);
  const u = useUnits();
  const [video, setVideo] = useState<Picked | null>(null);
  const [exerciseId, setExerciseId] = useState('low-bar-squat');
  const [angle, setAngle] = useState<CameraAngle>('side');
  const [load, setLoad] = useState<number | undefined>();
  const [fps, setFps] = useState(String(settings.defaultFps));
  const [picker, setPicker] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pick = async (source: 'camera' | 'library') => {
    setError(null);
    try {
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          setError('Camera permission was not granted. You can allow it in system settings, or import a video instead.');
          return;
        }
      }
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['videos'], allowsEditing: Platform.OS === 'ios', videoMaxDuration: 180, videoQuality: ImagePicker.UIImagePickerControllerQualityType.High };
      const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      if (result.canceled || !result.assets[0]) return;
      const a = result.assets[0];
      setVideo({ uri: a.uri, width: a.width || undefined, height: a.height || undefined, durationS: a.duration ? a.duration / 1000 : undefined });
    } catch (e) {
      setError(`Could not open the ${source === 'camera' ? 'camera' : 'library'}: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const create = async () => {
    if (!video) return;
    setBusy(true);
    try {
      const id = uid('v_');
      const uri = await storeVideoPrivately(video.uri, id);
      save({
        id,
        createdAt: new Date().toISOString(),
        uri,
        width: video.width,
        height: video.height,
        durationS: video.durationS,
        fps: Math.max(1, parseInt(fps, 10) || settings.defaultFps),
        exerciseId,
        angle,
        weightKg: load ? u.toKg(load) : undefined,
        reps: [],
        barPath: [],
        angles: [],
        observations: [],
      });
      router.replace(`/video/${id}` as Href);
    } catch (e) {
      setError(`Could not save the video: ${e instanceof Error ? e.message : String(e)}`);
      setBusy(false);
    }
  };

  return (
    <Screen back label="Analyze" title="New lift analysis">
      <Panel label="1 · Capture">
        {video ? (
          <View style={{ gap: space.sm }}>
            <T v="heading">Video selected</T>
            <T v="small">{[video.width && video.height ? `${video.width}×${video.height}` : null, video.durationS ? `${video.durationS.toFixed(1)} s` : null].filter(Boolean).join(' · ') || 'Ready'}</T>
            <Button small variant="secondary" title="Choose a different video" onPress={() => setVideo(null)} />
          </View>
        ) : (
          <View style={{ gap: space.sm }}>
            <Button title="Record with camera" icon="camera" onPress={() => pick('camera')} />
            <Button variant="secondary" title="Import from device" icon="import" onPress={() => pick('library')} />
            <T v="small">Side view, phone level with the bar, whole movement in frame. Include a plate for calibration.</T>
          </View>
        )}
        {error && <Note tone="warning">{error}</Note>}
      </Panel>

      <Panel label="2 · Describe the set">
        <ListRow title={exerciseName(exerciseId)} subtitle="Exercise — tap to change" icon="target" onPress={() => setPicker(true)} />
        <Segmented<CameraAngle>
          label="Camera angle"
          options={[{ value: 'side', label: 'Side' }, { value: 'oblique-45', label: '45°' }, { value: 'front', label: 'Front' }, { value: 'rear', label: 'Rear' }]}
          value={angle}
          onChange={setAngle}
        />
        {angle !== 'side' && <Note tone="limit">Bar path and velocity are measured in the camera plane. From this angle, front-to-back movement is not visible, so vertical measurements are less accurate.</Note>}
        <NumberField label="Load" unit={u.unit} value={load} onChange={setLoad} hint="Needed for power estimates and load-velocity profiles." />
        <Segmented label="Recording frame rate (fps)" options={['30', '60', '120', '240'].map((v) => ({ value: v, label: v }))} value={fps} onChange={setFps} />
        <T v="small">Frame rate sets timing precision (±1 frame). Record at normal speed with a high frame rate (60 fps or more): slow-motion exports play slower than real time, which would distort every duration and velocity.</T>
      </Panel>

      <Button title={busy ? 'Saving…' : 'Open analysis workspace'} icon="analyze" disabled={!video || busy} onPress={create} />
      {busy && <ActivityIndicator color={color.cyan} />}
      <ExercisePicker onlyVideo visible={picker} onClose={() => setPicker(false)} onPick={setExerciseId} />
    </Screen>
  );
}
