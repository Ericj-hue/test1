import { router, type Href } from 'expo-router';
import { useState } from 'react';

import { LineChart } from '@/components/charts';
import { Badge, Button, Chips, Field, ListRow, Metric, MetricRow, NumberField, Panel, Row, Screen, Segmented, T } from '@/components/ui';
import { FAMILY_LABEL } from '@/data/exercises';
import { useUnits } from '@/hooks/useUnits';
import { formatDate } from '@/lib/dates';
import type { AthleteProfile, LiftFamily } from '@/lib/types';
import { cloudConfigured } from '@/services/cloud';
import { useStore } from '@/store';
import { color } from '@/theme';

const GOALS = ['strength', 'powerlifting', 'hypertrophy', 'technique', 'power', 'research'];
const EQUIPMENT = ['barbell', 'dumbbell', 'machine', 'cable', 'vbt-device', 'tripod'];
const toggle = (l: string[], v: string) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v]);

export default function Profile() {
  const profile = useStore((s) => s.profile);
  const updateProfile = useStore((s) => s.updateProfile);
  const logBodyweight = useStore((s) => s.logBodyweight);
  const bwLog = useStore((s) => s.bodyweightLog);
  const u = useUnits();
  const [bw, setBw] = useState<number | undefined>();
  const set = (p: Partial<AthleteProfile>) => updateProfile(p);

  return (
    <Screen label="Profile" title={profile.displayName || 'Athlete'} right={<Button small variant="secondary" title="Settings" icon="settings" onPress={() => router.push('/settings')} />}>
      <Panel label="Athlete">
        <Field label="Display name" value={profile.displayName} onChangeText={(displayName) => set({ displayName })} />
        <Row>
          <NumberField style={{ flex: 1 }} label="Age" value={profile.age} onChange={(age) => set({ age })} />
          <NumberField style={{ flex: 1 }} label="Height" unit="cm" value={profile.heightCm} onChange={(heightCm) => set({ heightCm })} />
        </Row>
        <Segmented label="Sex (relative strength formulas)" options={[{ value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }, { value: 'none', label: 'Not set' }]} value={profile.sex ?? 'none'} onChange={(v) => set({ sex: v === 'none' ? undefined : v })} />
        <Segmented label="Training experience" options={[{ value: 'under-1', label: '<1y' }, { value: '1-3', label: '1–3y' }, { value: '3-5', label: '3–5y' }, { value: '5-10', label: '5–10y' }, { value: '10-plus', label: '10y+' }]} value={profile.experience ?? 'under-1'} onChange={(experience) => set({ experience })} />
        <NumberField label="Sessions per week" value={profile.frequency} onChange={(frequency) => set({ frequency })} />
      </Panel>

      <Panel label="Bodyweight">
        <MetricRow>
          <Metric label="Current" value={u.show(profile.bodyweightKg)} unit={u.unit} />
          <Metric label="7-entry average" value={bwLog.length ? u.show(bwLog.slice(-7).reduce((s, x) => s + x.kg, 0) / Math.min(7, bwLog.length)) : '—'} unit={u.unit} />
        </MetricRow>
        <LineChart yUnit={u.unit} series={[{ name: 'Bodyweight', points: bwLog.map((b) => ({ x: new Date(b.date).getTime(), y: u.fromKg(b.kg) })) }]} empty="Log your bodyweight on two or more days to see the trend." height={140} />
        <Row style={{ alignItems: 'flex-end' }}>
          <NumberField style={{ flex: 1 }} label="Log today's bodyweight" unit={u.unit} value={bw} onChange={setBw} />
          <Button title="Log" disabled={!bw} onPress={() => { if (bw) logBodyweight(u.toKg(bw), new Date().toISOString()); setBw(undefined); }} />
        </Row>
      </Panel>

      <Panel label="Tested maxima" title="Actual 1RM (entered)">
        <T v="small">Enter a true single you performed. It is shown separately from formula estimates.</T>
        {(['squat', 'bench', 'deadlift'] as LiftFamily[]).map((f) => (
          <NumberField
            key={f}
            label={FAMILY_LABEL[f]}
            unit={u.unit}
            value={profile.testedMax[f] ? Math.round(u.fromKg(profile.testedMax[f].kg) * 10) / 10 : undefined}
            onChange={(v) => {
              const next = { ...profile.testedMax };
              if (v) next[f] = { kg: u.toKg(v), date: new Date().toISOString() };
              else delete next[f];
              set({ testedMax: next });
            }}
            hint={profile.testedMax[f] ? `Recorded ${formatDate(profile.testedMax[f].date, 'long')}` : undefined}
          />
        ))}
      </Panel>

      <Panel label="Training preferences">
        <Chips label="Goals" options={GOALS.map((g) => ({ value: g, label: g }))} selected={profile.goals} onToggle={(g) => set({ goals: toggle(profile.goals, g) })} />
        <Chips label="Equipment" options={EQUIPMENT.map((g) => ({ value: g, label: g }))} selected={profile.equipment} onToggle={(g) => set({ equipment: toggle(profile.equipment, g) })} />
      </Panel>

      <Panel label="Body proportions">
        <ListRow icon="ruler" title="Personal movement profile" subtitle="Arm, wingspan, femur, tibia and torso lengths" onPress={() => router.push('/biomechanics?tab=profile' as Href)} />
      </Panel>

      <Panel label="Connected devices">
        {['Apple Health / Health Connect', 'Heart-rate & HRV wearables', 'Bluetooth VBT sensors', 'Nutrition platforms'].map((d) => (
          <Row key={d}>
            <T v="small" style={{ flex: 1, color: color.textDim }}>{d}</T>
            <Badge text="Not connected" tone={color.textMuted} />
          </Row>
        ))}
        <T v="small">Device integrations need native modules in a development build and are not configured. Enter values manually in Recovery and in each set.</T>
      </Panel>

      <Panel label="Workspace">
        <ListRow icon="profile" title="Account & cloud backup" subtitle={cloudConfigured ? 'Optional: back up and restore your data' : 'Not configured in this build'} onPress={() => router.push('/account' as Href)} />
        <ListRow icon="flag" title="Coach & research workspace" subtitle="Not built yet: coach access needs accounts" />
        <ListRow icon="share" title="Reports & data export" onPress={() => router.push('/report' as Href)} />
        <ListRow icon="settings" title="Settings, privacy & data" onPress={() => router.push('/settings')} />
      </Panel>
    </Screen>
  );
}
