import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { art } from '@/art';
import { GoalsStep, LifterStep, LiftsStep, PersonalStep, type Draft } from '@/components/ProfileForm';
import { Bar, Btn, Field, Note, Screen, T, ToggleRow, List, toast } from '@/components/ui';
import { ymd } from '@/engine';
import { askPermission } from '@/services/notify';
import { get, setPrefs, useApp } from '@/store';
import { c } from '@/theme';

const STEPS = [
  { title: 'You', sub: 'Only your name is needed. Skip anything you like and change it later.', art: art.profile },
  { title: 'Your lifting', sub: 'How you train and compete.', art: art.train },
  { title: 'Your numbers', sub: 'Your current bests, if you know them. They set the marks to beat.', art: art.deadlift },
  { title: 'Your goals', sub: 'What the work is for.', art: art.competition },
  { title: 'Ready', sub: 'A last check, then your first session.', art: art.hero },
];

export default function Onboarding() {
  const [step, setStep] = useState(0);
  const me = useApp((s) => s.db.profile.me);
  const prefs = useApp((s) => s.db.prefs.me);
  const [d, setD] = useState<Draft>({ ...me, unit: prefs.unit, weeklyTarget: prefs.weeklyTarget, notifyWorkout: prefs.notify.workout });
  const [done, setDone] = useState(false);
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));
  if (me.onboarded && !done) return <Redirect href="/" />;
  const s = STEPS[step];
  const last = step === STEPS.length - 1;
  const needName = step === 0 && !d.name.trim();

  const finish = async () => {
    setDone(true);
    const { unit, weeklyTarget, notifyWorkout, ...profile } = d;
    const allowed = notifyWorkout ? await askPermission() : false;
    setPrefs({ unit, weeklyTarget, notify: { ...prefs.notify, workout: notifyWorkout && allowed } });
    if (profile.bodyweightKg && !Object.keys(get().db.bodyweight).length) get().put('bodyweight', { id: `bw-${ymd(Date.now())}`, modifiedAt: 0, date: ymd(Date.now()), kg: profile.bodyweightKg });
    get().put('profile', { ...profile, name: profile.name.trim(), onboarded: true, avatar: profile.sex === 'female' && profile.avatar.body === 'athlete' ? { ...profile.avatar, body: 'valkyrie' } : profile.avatar });
    router.replace('/');
    toast(`Welcome, ${profile.name.trim()}`);
  };
  return (
    <Screen
      key={step} title={s.title} sub={s.sub} art={s.art} artHeight={230} narrow back={false}
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Btn title="Back" kind="ghost" onPress={() => (step ? setStep(step - 1) : router.replace('/welcome'))} style={{ flex: 1 }} />
          <Btn title={last ? 'Enter the forge' : needName ? 'Add your name' : 'Continue'} disabled={needName} onPress={() => (last ? void finish() : setStep(step + 1))} style={{ flex: 2 }} />
        </View>
      }
    >
      <Bar value={(step + 1) / STEPS.length} label={`Step ${step + 1} of ${STEPS.length}`} />
      {step === 0 ? <PersonalStep d={d} set={set} /> : null}
      {step === 1 ? <LifterStep d={d} set={set} /> : null}
      {step === 2 ? <LiftsStep d={d} set={set} /> : null}
      {step === 3 ? <GoalsStep d={d} set={set} /> : null}
      {last ? (
        <View style={{ gap: 18 }}>
          <T k="body" color={c.silver}>Set your weekly target. Streaks count weeks, so rest days never break one.</T>
          <Field label="Sessions a week to aim for" numeric value={String(d.weeklyTarget)} onChange={(v) => { const n = Number(v.replace(/\D/g, '')); if (n <= 7) set({ weeklyTarget: Math.max(1, n) }); }} />
          <List><ToggleRow title="Training reminders" sub="Only on your training days. Change or stop them any time." value={d.notifyWorkout} onChange={(notifyWorkout) => set({ notifyWorkout })} last /></List>
          <Note>Everything is stored on this device. Nothing is shared unless you choose to.</Note>
        </View>
      ) : null}
    </Screen>
  );
}
