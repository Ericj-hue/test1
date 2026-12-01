/** The athlete questions, shared by onboarding and "Edit profile". Everything but the name is optional. */
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { classOptions, DAYS, FEDERATIONS, fmt, fromKg, LIFT_NAME, LIFTS, toKg, validYmd, weightClass, type Lift, type Profile, type Unit } from '@/engine';
import { useDb } from '@/store';
import { LIFT_COLOR } from '@/theme';
import { Chips, Cols, Field, parseNum, T } from './ui';

export type Draft = Profile & { unit: Unit; weeklyTarget: number; notifyWorkout: boolean };
type Set = (p: Partial<Draft>) => void;

export const COUNTRIES = 'AE AR AT AU BD BE BG BR CA CH CL CN CO CZ DE DK EE EG ES FI FR GB GR HK HR HU ID IE IL IN IR IS IT JP KE KR KZ LK LT LV MX MY NG NL NO NP NZ PE PH PK PL PT RO RS RU SA SE SG SI SK TH TR TW UA US UY VN ZA'.split(' ');
const opt = <V extends string>(o: Record<V, string>) => (Object.entries(o) as [V, string][]).map(([v, label]) => ({ v, label }));
export const EXPERIENCE = { new: 'Brand new', beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced', elite: 'Elite' } as const;
export const GOALS = { total: 'Increase my total', lift: 'Improve one lift', muscle: 'Build muscle', relative: 'Relative strength', class: 'Reach a weight class', compete: 'Prepare for a meet', technique: 'Improve technique', return: 'Return after a break' } as const;
const EQUIP = { raw: 'Raw (sleeves)', wraps: 'Raw with wraps', single: 'Single-ply', multi: 'Multi-ply' } as const;
const GYM = { rack: 'Power rack', bench: 'Competition bench', platform: 'Deadlift platform', mono: 'Monolift', calibrated: 'Calibrated plates', dumbbells: 'Dumbbells', machines: 'Machines' } as const;

function Q({ title, children, hint }: { title: string; children: ReactNode; hint?: string }) {
  return (
    <View style={{ gap: 9 }}>
      <T k="strong">{title}</T>
      {children}
      {hint ? <T k="label">{hint}</T> : null}
    </View>
  );
}

/** A number field that keeps what is typed and saves only valid values. */
export function NumField({ label, value, onChange, suffix, lo, hi, hint, placeholder }: { label?: string; value: number | undefined; onChange: (n: number | undefined) => void; suffix?: string; lo: number; hi: number; hint?: string; placeholder?: string }) {
  const [text, setText] = useState(value === undefined ? '' : String(value));
  const [err, setErr] = useState<string | null>(null);
  return (
    <Field
      label={label} value={text} numeric suffix={suffix} hint={hint} placeholder={placeholder} error={err}
      onChange={(s) => {
        setText(s);
        if (!s.trim()) {
          setErr(null);
          return onChange(undefined);
        }
        const n = parseNum(s);
        const bad = n === undefined || n < lo || n > hi;
        setErr(bad ? `Enter a number from ${lo} to ${hi}.` : null);
        if (!bad) onChange(n);
      }}
    />
  );
}

export function PersonalStep({ d, set }: { d: Draft; set: Set }) {
  const u = d.unit;
  const age = d.birthYear ? new Date().getFullYear() - d.birthYear : undefined;
  return (
    <View style={{ gap: 20 }}>
      <Field label="Name" value={d.name} onChange={(name) => set({ name })} placeholder="What should we call you?" max={40} />
      <Q title="Units"><Chips options={[{ v: 'kg', label: 'Kilograms' }, { v: 'lb', label: 'Pounds' }]} value={u} onChange={(unit) => set({ unit })} /></Q>
      <Cols min={150}>
        <NumField label="Age" value={age} lo={13} hi={100} onChange={(n) => set({ birthYear: n ? new Date().getFullYear() - Math.round(n) : undefined })} />
        <NumField label="Height" value={d.heightCm} lo={100} hi={240} suffix="cm" onChange={(heightCm) => set({ heightCm })} />
        <NumField key={u} label="Bodyweight" value={d.bodyweightKg ? fromKg(d.bodyweightKg, u) : undefined} lo={u === 'kg' ? 30 : 66} hi={u === 'kg' ? 300 : 660} suffix={u} onChange={(n) => set({ bodyweightKg: n ? toKg(n, u) : undefined })} />
      </Cols>
      <Q title="Scoring category" hint="DOTS, Wilks and IPF GL use separate men's and women's formulas. Used for nothing else.">
        <Chips options={[{ v: 'male', label: "Men's" }, { v: 'female', label: "Women's" }]} value={d.sex} onChange={(sex) => set({ sex: d.sex === sex ? undefined : sex })} />
      </Q>
      <Field label="Country (two letters)" value={d.country ?? ''} onChange={(s) => set({ country: s.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2) || undefined })} placeholder="GB" max={2} error={d.country && d.country.length === 2 && !COUNTRIES.includes(d.country) ? 'We do not recognise that code.' : null} />
    </View>
  );
}
export function LifterStep({ d, set }: { d: Draft; set: Set }) {
  const db = useDb();
  const feds = [...FEDERATIONS, ...Object.values(db.federations)];
  const f = feds.find((x) => x.id === d.federation) ?? feds[0];
  return (
    <View style={{ gap: 22 }}>
      <Q title="Experience"><Chips options={opt(EXPERIENCE)} value={d.experience} onChange={(experience) => set({ experience })} /></Q>
      <Cols min={150}>
        <NumField label="Years training" value={d.trainingYears} lo={0} hi={70} onChange={(trainingYears) => set({ trainingYears })} />
        <NumField label="Sessions a week" value={d.frequency} lo={1} hi={14} onChange={(n) => set({ frequency: n, weeklyTarget: n ? Math.min(7, Math.round(n)) : d.weeklyTarget })} />
      </Cols>
      <Q title="Squat style"><Chips options={[{ v: 'low', label: 'Low bar' }, { v: 'high', label: 'High bar' }]} value={d.style?.squat} onChange={(squat) => set({ style: { ...d.style, squat } })} /></Q>
      <Q title="Deadlift style"><Chips options={[{ v: 'conventional', label: 'Conventional' }, { v: 'sumo', label: 'Sumo' }]} value={d.style?.deadlift} onChange={(deadlift) => set({ style: { ...d.style, deadlift } })} /></Q>
      <Q title="Competing"><Chips options={[{ v: 'no', label: 'Not for me' }, { v: 'curious', label: 'Curious' }, { v: 'yes', label: 'I compete' }]} value={d.competes} onChange={(competes) => set({ competes })} /></Q>
      <Q title="Equipment category"><Chips options={opt(EQUIP)} value={d.equipment} onChange={(equipment) => set({ equipment })} /></Q>
      <Q title="Weight classes"><Chips options={feds.map((x) => ({ v: x.id, label: x.name }))} value={f.id} onChange={(federation) => set({ federation, weightClass: undefined })} /></Q>
      {d.sex ? (
        <Q title="Your class" hint={d.bodyweightKg ? `At ${fmt(d.bodyweightKg, 'kg')} you would weigh in as ${weightClass(f, d.sex, d.bodyweightKg)}.` : f.note}>
          <Chips options={classOptions(f, d.sex).map((v) => ({ v, label: v }))} value={d.weightClass} onChange={(w) => set({ weightClass: w, federation: f.id })} />
        </Q>
      ) : null}
      <Q title="What your gym has"><Chips multi options={opt(GYM)} value={d.gymAccess ?? []} onChange={(v) => set({ gymAccess: (d.gymAccess ?? []).includes(v) ? d.gymAccess!.filter((x) => x !== v) : [...(d.gymAccess ?? []), v] })} /></Q>
      <Field label="When can you get to the gym?" value={d.gymHours ?? ''} onChange={(gymHours) => set({ gymHours })} placeholder="Weekday evenings, open 24h..." />
    </View>
  );
}
function LiftInput({ l, d, set }: { l: Lift; d: Draft; set: Set }) {
  const u = d.unit;
  const h = d.history[l];
  const [date, setDate] = useState(h?.date ?? '');
  const put = (kg: number | undefined, dt: string) => {
    const history = { ...d.history };
    if (kg) history[l] = { kg, date: validYmd(dt) ? dt : undefined };
    else delete history[l];
    set({ history });
  };
  return (
    <View style={{ borderLeftWidth: 3, borderColor: LIFT_COLOR[l], paddingLeft: 14, gap: 10 }}>
      <T k="h3">{LIFT_NAME[l]}</T>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}><NumField label="Best single" value={h ? fromKg(h.kg, u) : undefined} lo={1} hi={u === 'kg' ? 600 : 1320} suffix={u} onChange={(n) => put(n ? toKg(n, u) : undefined, date)} /></View>
        <Field style={{ flex: 1 }} label="Date (optional)" value={date} placeholder="2026-03-14" onChange={(s) => { setDate(s); put(h?.kg, s); }} error={date && !validYmd(date) ? 'Use YYYY-MM-DD.' : null} />
      </View>
    </View>
  );
}
export function LiftsStep({ d, set }: { d: Draft; set: Set }) {
  return (
    <View style={{ gap: 24 }}>
      {LIFTS.map((l) => <LiftInput key={`${l}${d.unit}`} l={l} d={d} set={set} />)}
      <NumField key={d.unit} label="Best competition total (optional)" value={d.bestMeetTotal ? fromKg(d.bestMeetTotal, d.unit) : undefined} lo={1} hi={3000} suffix={d.unit} onChange={(n) => set({ bestMeetTotal: n ? toKg(n, d.unit) : undefined })} hint="These are marked as reported by you. New records have to beat them." />
    </View>
  );
}
export function GoalsStep({ d, set }: { d: Draft; set: Set }) {
  return (
    <View style={{ gap: 22 }}>
      <Q title="What are you training for?"><Chips multi options={opt(GOALS)} value={d.goals} onChange={(v) => set({ goals: d.goals.includes(v) ? d.goals.filter((x) => x !== v) : [...d.goals, v] })} /></Q>
      <Q title="Training days"><Chips multi options={DAYS.map((label, v) => ({ v, label }))} value={d.days} onChange={(v) => set({ days: d.days.includes(v) ? d.days.filter((x) => x !== v) : [...d.days, v].sort() })} /></Q>
      <Q title="Preferred time"><Chips options={[{ v: 'morning', label: 'Morning' }, { v: 'midday', label: 'Midday' }, { v: 'evening', label: 'Evening' }, { v: 'varies', label: 'It varies' }]} value={d.time} onChange={(time) => set({ time })} /></Q>
      <Q title="Favourite training"><Chips multi options={[{ v: 'comp', label: 'Competition lifts' }, { v: 'variations', label: 'Variations' }, { v: 'barbell', label: 'Barbell accessories' }, { v: 'machines', label: 'Machines' }, { v: 'bodyweight', label: 'Bodyweight' }]} value={d.exercisePrefs ?? []} onChange={(v) => set({ exercisePrefs: (d.exercisePrefs ?? []).includes(v) ? d.exercisePrefs!.filter((x) => x !== v) : [...(d.exercisePrefs ?? []), v] })} /></Q>
      <Q title="Coaching style"><Chips options={[{ v: 'direct', label: 'Direct' }, { v: 'supportive', label: 'Supportive' }, { v: 'technical', label: 'Technical' }]} value={d.coaching} onChange={(coaching) => set({ coaching })} /></Q>
    </View>
  );
}
