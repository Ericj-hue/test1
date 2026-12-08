import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Chips, Field, NumberField, Note, Panel, Row, Screen, Segmented, T } from '@/components/ui';
import { toKg } from '@/lib/strength';
import type { AthleteProfile, Unit } from '@/lib/types';
import { EMPTY_PROFILE, useStore } from '@/store';
import { color, space } from '@/theme';

const GOALS = [
  { value: 'strength', label: 'Maximal strength' },
  { value: 'powerlifting', label: 'Compete in powerlifting' },
  { value: 'hypertrophy', label: 'Muscle size' },
  { value: 'technique', label: 'Technique' },
  { value: 'power', label: 'Speed & power' },
  { value: 'research', label: 'Research / coaching' },
];
const LIFTS = [
  { value: 'squat', label: 'Squat' },
  { value: 'bench', label: 'Bench press' },
  { value: 'deadlift', label: 'Deadlift' },
  { value: 'ohp', label: 'Overhead press' },
];
const EQUIPMENT = [
  { value: 'barbell', label: 'Barbell & rack' },
  { value: 'dumbbell', label: 'Dumbbells' },
  { value: 'machine', label: 'Machines' },
  { value: 'cable', label: 'Cables' },
  { value: 'vbt-device', label: 'VBT device' },
  { value: 'tripod', label: 'Phone tripod' },
];

const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

export default function Onboarding() {
  const complete = useStore((s) => s.completeOnboarding);
  const [step, setStep] = useState(0);
  const [unit, setUnit] = useState<Unit>('kg');
  const [p, setP] = useState<AthleteProfile>({ ...EMPTY_PROFILE, mainLifts: ['squat', 'bench', 'deadlift'], equipment: ['barbell'] });
  const [bw, setBw] = useState<number | undefined>();
  const set = (patch: Partial<AthleteProfile>) => setP((x) => ({ ...x, ...patch }));

  const finish = (to: '/' | '/video/new') => {
    complete({ ...p, displayName: p.displayName.trim() || 'Athlete', bodyweightKg: bw ? toKg(bw, unit) : undefined }, unit);
    router.replace('/');
    if (to !== '/') router.push(to);
  };

  return (
    <Screen>
      <View style={{ gap: space.xs, paddingTop: space.xl }}>
        <T v="label" style={{ color: color.cyan }}>{`Step ${step + 1} of 4`}</T>
        <View style={{ flexDirection: 'row', gap: 4 }}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={{ flex: 1, height: 2, backgroundColor: i <= step ? color.cyan : color.line }} />
          ))}
        </View>
      </View>

      {step === 0 && (
        <View style={{ gap: space.lg, paddingTop: space.xl }}>
          <T v="label" style={{ color: color.ice }}>StrengthMandem</T>
          <T v="display" style={{ fontSize: 34 }}>The intelligence behind strength.</T>
          <T v="body">A sports science laboratory for your lifting: record your lifts, measure how you and the bar moved, and see what your data says — with the uncertainty shown, not hidden.</T>
          <Panel>
            {[
              ['Capture', 'Record or import lifting video.'],
              ['Measure', 'Rep timing, bar path, joint angles and velocity — each labelled as measured or estimated.'],
              ['Understand', 'Strength trends, load-velocity profiles and training load.'],
              ['Optimize', 'Run structured experiments on your own training.'],
            ].map(([a, b]) => (
              <View key={a} style={{ gap: 2 }}>
                <T v="heading">{a}</T>
                <T v="small">{b}</T>
              </View>
            ))}
          </Panel>
          <T v="small">Everything you enter stays on this device. Videos are private and never uploaded.</T>
          <Button title="Set up my athlete profile" onPress={() => setStep(1)} />
        </View>
      )}

      {step === 1 && (
        <View style={{ gap: space.lg }}>
          <T v="title">About you</T>
          <T v="body">All optional. Each one says what it is used for.</T>
          <Field label="Display name" value={p.displayName} onChangeText={(t) => set({ displayName: t })} placeholder="Athlete" autoCapitalize="words" />
          <Segmented label="Units" options={[{ value: 'kg', label: 'Kilograms' }, { value: 'lb', label: 'Pounds' }]} value={unit} onChange={setUnit} />
          <Segmented
            label="Sex (for DOTS, Wilks and IPF GL)"
            options={[{ value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }, { value: 'none', label: 'Skip' }]}
            value={p.sex ?? 'none'}
            onChange={(v) => set({ sex: v === 'none' ? undefined : v })}
          />
          <Row>
            <NumberField style={{ flex: 1 }} label="Age" value={p.age} onChange={(age) => set({ age })} />
            <NumberField style={{ flex: 1 }} label="Height" unit="cm" value={p.heightCm} onChange={(heightCm) => set({ heightCm })} />
          </Row>
          <NumberField label="Bodyweight" unit={unit} value={bw} onChange={setBw} hint="Used for relative strength scores and bodyweight trends." />
          <Note>Height and limb lengths help compare you with your own previous movement — never with a universal standard.</Note>
          <Row>
            <Button variant="secondary" title="Back" onPress={() => setStep(0)} style={{ flex: 1 }} />
            <Button title="Continue" onPress={() => setStep(2)} style={{ flex: 2 }} />
          </Row>
        </View>
      )}

      {step === 2 && (
        <View style={{ gap: space.lg }}>
          <T v="title">Your training</T>
          <Segmented
            label="Training experience"
            options={[
              { value: 'under-1', label: '<1y' },
              { value: '1-3', label: '1–3y' },
              { value: '3-5', label: '3–5y' },
              { value: '5-10', label: '5–10y' },
              { value: '10-plus', label: '10y+' },
            ]}
            value={p.experience ?? 'under-1'}
            onChange={(experience) => set({ experience })}
          />
          <NumberField label="Sessions per week" value={p.frequency} onChange={(frequency) => set({ frequency })} hint="Used as the baseline for training-frequency analysis." />
          <Chips label="Goals" options={GOALS} selected={p.goals} onToggle={(v) => set({ goals: toggle(p.goals, v) })} />
          <Chips label="Main lifts" options={LIFTS} selected={p.mainLifts} onToggle={(v) => set({ mainLifts: toggle(p.mainLifts, v) })} />
          <Chips label="Equipment" hint="Exercise suggestions only use what you have." options={EQUIPMENT} selected={p.equipment} onToggle={(v) => set({ equipment: toggle(p.equipment, v) })} />
          <Row>
            <Button variant="secondary" title="Back" onPress={() => setStep(1)} style={{ flex: 1 }} />
            <Button title="Continue" onPress={() => setStep(3)} style={{ flex: 2 }} />
          </Row>
        </View>
      )}

      {step === 3 && (
        <View style={{ gap: space.lg }}>
          <T v="title">{`Ready${p.displayName.trim() ? `, ${p.displayName.trim()}` : ''}`}</T>
          <T v="body">The best first step is a guided video analysis of one set. You will mark each rep on the video, track the bar, and get timing, bar path and — with a calibration — velocity.</T>
          <Panel label="For a good first recording">
            {['Side view, phone level with the bar, about 3 m away.', 'Whole body and both ends of the movement in frame.', 'Phone on a tripod or stable surface.', 'A standard 45 cm plate visible, for calibration.'].map((t) => (
              <Row key={t} gap={space.sm}>
                <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: color.cyan }} />
                <T v="small" style={{ flex: 1, color: color.textDim }}>{t}</T>
              </Row>
            ))}
          </Panel>
          <Button title="Start guided video analysis" icon="video" onPress={() => finish('/video/new')} />
          <Button variant="secondary" title="Go to my overview" onPress={() => finish('/')} />
        </View>
      )}
    </Screen>
  );
}
