import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Btn, Chips, Field, Head, List, Note, Screen, T, toast, ToggleRow, go } from '@/components/ui';
import { rpc, useAccount } from '@/services/account';
import { setPrefs, usePrefs, useProfile } from '@/store';
import { c } from '@/theme';

/** Sends the community profile with exactly what the switches allow. */
export function useSaveSocial() {
  const me = useProfile();
  const pr = usePrefs();
  return (handle: string, v = pr.privacy) =>
    rpc('social_save', { p: { handle, name: (me.name || handle).slice(0, 40), country: me.country, sex: me.sex, birth_year: me.birthYear, weight_class: me.weightClass, equipment: me.equipment, experience: me.experience, federation: me.federation, visibility: v.profile, leaderboard: v.leaderboard, share_bodyweight: v.shareBodyweight, share_prs: v.sharePrs, share_workouts: v.shareWorkouts } });
}

export default function Privacy() {
  const pr = usePrefs();
  const user = useAccount((s) => s.user);
  const saveSocial = useSaveSocial();
  const [handle, setHandle] = useState('');
  const [has, setHas] = useState(false);
  const [busy, setBusy] = useState(false);
  const v = pr.privacy;
  useEffect(() => {
    if (user) rpc<{ handle: string } | null>('social_me').then((m) => { if (m) { setHandle(m.handle); setHas(true); } }, () => {});
  }, [user]);
  const set = (p: Partial<typeof v>) => {
    const n = { ...v, ...p };
    setPrefs({ privacy: n });
    if (user && has) saveSocial(handle, n).catch((e: Error) => toast(`${e.message} Not updated online yet.`, 'bad'));
  };
  const save = async () => {
    if (!/^[a-z0-9_]{3,20}$/.test(handle)) return toast('Handles are 3–20 letters, numbers or _', 'bad');
    setBusy(true);
    try {
      await saveSocial(handle);
      setHas(true);
      toast('Community profile saved');
    } catch (e) {
      toast(/unique|duplicate/i.test((e as Error).message) ? 'That handle is taken' : (e as Error).message, 'bad');
    }
    setBusy(false);
  };
  return (
    <Screen title="Privacy" sub="Everything is private until you change it here." narrow tint={c.orange}>
      {!user ? <Note title="Nothing is online">You are not signed in, so your training exists only on this device.</Note> : (
        <View style={{ gap: 12 }}>
          <Head style={{ marginBottom: 0 }}>Community profile</Head>
          <Field label="Handle" value={handle} onChange={(s) => setHandle(s.toLowerCase().replace(/[^a-z0-9_]/g, ''))} max={20} placeholder="your_handle" />
          <Btn title={has ? 'Save handle' : 'Create community profile'} busy={busy} onPress={() => void save()} />
        </View>
      )}
      <View style={{ gap: 10 }}>
        <T k="strong">Who can see your profile</T>
        <Chips options={[{ v: 'private', label: 'Only me' }, { v: 'friends', label: 'Friends' }, { v: 'public', label: 'Everyone' }]} value={v.profile} onChange={(profile) => set({ profile })} />
      </View>
      <List>
        <ToggleRow title="Appear on leaderboards" sub="Ranked from sets you synced. Shown only to people who can see your profile" value={v.leaderboard} onChange={(leaderboard) => set({ leaderboard })} />
        <ToggleRow title="Show my bodyweight" sub="Off: only your weight class is shown" value={v.shareBodyweight} onChange={(shareBodyweight) => set({ shareBodyweight })} />
        <ToggleRow title="Share records and achievements" sub="Turning this off deletes past posts of them" value={v.sharePrs} onChange={(sharePrs) => set({ sharePrs })} />
        <ToggleRow title="Share workouts" sub="Only ones you post. Turning this off deletes past workout posts" value={v.shareWorkouts} onChange={(shareWorkouts) => set({ shareWorkouts })} last />
      </List>
      <List><ToggleRow title="Cloud coach" sub="Sends a summary of your log, without your name, notes or photos, when you ask a question" value={v.coachCloud} onChange={(coachCloud) => set({ coachCloud })} last /></List>
      <Note>Recovery check-ins, nutrition, notes and videos are never visible to anyone else.</Note>
      <Btn small kind="ghost" title="Account and data deletion" onPress={() => go('/account')} style={{ alignSelf: 'flex-start' }} />
    </Screen>
  );
}
