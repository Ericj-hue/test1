import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { GoalsStep, LifterStep, LiftsStep, PersonalStep, type Draft } from '@/components/ProfileForm';
import { Btn, Chips, Screen, T, toast } from '@/components/ui';
import { get, setPrefs, usePrefs, useProfile } from '@/store';
import { c } from '@/theme';

export default function EditAthlete() {
  const me = useProfile();
  const pr = usePrefs();
  const [tab, setTab] = useState('you');
  const [d, setD] = useState<Draft>({ ...me, unit: pr.unit, weeklyTarget: pr.weeklyTarget, notifyWorkout: pr.notify.workout });
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));
  const photo = async () => {
    try {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.4, base64: true });
      const a = r.canceled ? null : r.assets[0];
      if (!a) return;
      const uri = a.base64 ? `data:${a.mimeType ?? 'image/jpeg'};base64,${a.base64}` : a.uri;
      if (uri.length > 260000) return toast('That picture is too large. Crop it or choose a smaller one.', 'bad');
      set({ photo: uri });
    } catch {
      toast('Could not open your photos', 'bad');
    }
  };
  const save = () => {
    if (!d.name.trim()) return toast('Your name cannot be empty', 'bad');
    const { unit, weeklyTarget, notifyWorkout, ...p } = d;
    void notifyWorkout;
    setPrefs({ unit, weeklyTarget });
    get().put('profile', { ...p, name: p.name.trim(), onboarded: true, avatar: get().db.profile.me.avatar });
    toast('Profile saved');
    if (router.canGoBack()) router.back();
    else router.replace('/profile');
  };
  return (
    <Screen title="Edit profile" narrow tint={c.orange} footer={<Btn title="Save profile" onPress={save} />}>
      <Chips wrap={false} options={[{ v: 'you', label: 'You' }, { v: 'lifting', label: 'Lifting' }, { v: 'bests', label: 'Bests' }, { v: 'goals', label: 'Goals' }]} value={tab} onChange={setTab} />
      {tab === 'you' ? (
        <View style={{ gap: 20 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View style={{ width: 84, height: 84, borderRadius: 4, backgroundColor: c.raised, overflow: 'hidden' }}>{d.photo ? <Image source={d.photo} style={{ width: 84, height: 84 }} contentFit="cover" alt="Your photo" /> : null}</View>
            <View style={{ gap: 8 }}><Btn small kind="ghost" title={d.photo ? 'Change photo' : 'Add photo'} onPress={() => void photo()} />{d.photo ? <Btn small kind="ghost" title="Remove" onPress={() => set({ photo: undefined })} /> : <T k="label">Optional. Your 3D athlete is used otherwise.</T>}</View>
          </View>
          <PersonalStep d={d} set={set} />
        </View>
      ) : tab === 'lifting' ? <LifterStep d={d} set={set} /> : tab === 'bests' ? <LiftsStep d={d} set={set} /> : <GoalsStep d={d} set={set} />}
    </Screen>
  );
}
