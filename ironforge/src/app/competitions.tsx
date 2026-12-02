import { useState } from 'react';
import { View } from 'react-native';

import { art } from '@/art';
import { NumField } from '@/components/ProfileForm';
import { Btn, Chips, Empty, Field, go, Head, List, Note, Row, Screen, Sheet, T, Tag, toast } from '@/components/ui';
import { classOptions, countdown, emptyAttempts, FEDERATIONS, fmt, fromKg, makeId, meetResult, niceDate, PREP_LIST, SCORE_VERSIONS, toKg, validYmd, ymd, addDays, type Competition, type Federation } from '@/engine';
import { get, useData, useUnit } from '@/store';
import { c } from '@/theme';

export default function Competitions() {
  const d = useData();
  const u = useUnit();
  const [make, setMake] = useState(false);
  const [fed, setFed] = useState<Federation | 'new' | null>(null);
  const all = Object.values(d.db.competitions).sort((a, b) => b.date.localeCompare(a.date));
  const planned = all.filter((x) => x.status === 'planned').reverse();
  const done = all.filter((x) => x.status === 'done');
  const feds = Object.values(d.db.federations);
  return (
    <Screen title="Competition hall" sub="Plan the meet, run the day, keep the result." art={art.competition} artHeight={320} artPosition="center">
      <Btn title="Add a competition" icon="plus" onPress={() => setMake(true)} style={{ alignSelf: 'flex-start' }} />
      {planned.length ? <View><Head>Coming up</Head><List>{planned.map((m, i, a) => { const n = countdown(m, ymd(d.now)); return <Row key={m.id} title={m.name} sub={`${niceDate(m.date, true)}${m.location ? `, ${m.location}` : ''}, ${m.weightClass} kg`} right={<View style={{ alignItems: 'flex-end' }}><T k="num" size={26} color={c.orange}>{n < 0 ? 'Past' : n}</T>{n >= 0 ? <T k="label">days</T> : null}</View>} onPress={() => go(`/competition/${m.id}`)} last={i === a.length - 1} />; })}</List></View> : null}
      <View>
        <Head>Results</Head>
        {done.length ? <List>{done.map((m, i, a) => { const r = meetResult(m); return <Row key={m.id} title={m.name} sub={`${niceDate(m.date, true)}, ${r.good}/${r.taken} attempts`} icon="trophy" color={m.place === 1 ? '#F5B13D' : c.silver} right={<View style={{ alignItems: 'flex-end', gap: 3 }}><T k="num" size={22}>{r.total ? fmt(r.total, u) : 'No total'}</T>{m.place ? <Tag color={m.place === 1 ? '#F5B13D' : c.silver}>{`Place ${m.place}`}</Tag> : null}</View>} onPress={() => go(`/competition/${m.id}`)} last={i === a.length - 1} />; })}</List> : <Empty icon="trophy" title="No results yet" text="Past meets can be added too: choose the date and enter the attempts." />}
      </View>
      <View>
        <Head right={<Btn small kind="ghost" title="Add" onPress={() => setFed('new')} />} sub="Weight classes and scoring">Federations</Head>
        <List>
          {FEDERATIONS.map((f) => <Row key={f.id} title={f.name} sub={`${f.note ?? ''} Scored by ${SCORE_VERSIONS[f.scoring]}.`} />)}
          {feds.map((f) => <Row key={f.id} title={f.name} sub={`Men ${f.classesM.join(', ')}. Women ${f.classesF.join(', ')}.`} onPress={() => setFed(f)} />)}
        </List>
      </View>
      {make ? <NewMeet onClose={() => setMake(false)} /> : null}
      {fed ? <FedSheet f={fed === 'new' ? undefined : fed} onClose={() => setFed(null)} /> : null}
    </Screen>
  );
}

export function MeetForm({ m, set }: { m: Competition; set: (p: Partial<Competition>) => void }) {
  const d = useData();
  const u = useUnit();
  const feds = [...FEDERATIONS, ...Object.values(d.db.federations)];
  const f = feds.find((x) => x.id === m.federation) ?? feds[0];
  const sex = m.sex ?? d.profile?.sex ?? 'male';
  return (
    <View style={{ gap: 14 }}>
      <Field label="Name" value={m.name} onChange={(name) => set({ name })} placeholder="City Open" />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Field style={{ flex: 1 }} label="Date" value={m.date} onChange={(date) => set({ date })} error={validYmd(m.date) ? null : 'YYYY-MM-DD'} />
        <Field style={{ flex: 1 }} label="Location" value={m.location ?? ''} onChange={(location) => set({ location })} />
      </View>
      <T k="strong">Federation</T>
      <Chips options={feds.map((x) => ({ v: x.id, label: x.name }))} value={m.federation} onChange={(federation) => set({ federation, weightClass: '' })} />
      <T k="strong">Category</T>
      <Chips options={[{ v: 'male', label: "Men's" }, { v: 'female', label: "Women's" }]} value={sex} onChange={(x) => set({ sex: x, weightClass: '' })} />
      <T k="strong">Weight class</T>
      <Chips options={classOptions(f, sex).map((v) => ({ v, label: v }))} value={m.weightClass} onChange={(weightClass) => set({ weightClass })} />
      <T k="strong">Equipment</T>
      <Chips options={[{ v: 'raw', label: 'Raw' }, { v: 'wraps', label: 'Wraps' }, { v: 'single', label: 'Single-ply' }, { v: 'multi', label: 'Multi-ply' }]} value={m.equipment} onChange={(equipment) => set({ equipment })} />
      <NumField key={u} label="Target total (optional)" value={m.targetTotal ? fromKg(m.targetTotal, u) : undefined} lo={u === 'kg' ? 75 : 165} hi={u === 'kg' ? 1500 : 3300} suffix={u} onChange={(n) => set({ targetTotal: n ? toKg(n, u) : undefined })} />
    </View>
  );
}
/** Returns a message when the meet details are not usable, otherwise null. */
function meetProblem(m: Competition): string | null {
  if (!m.name.trim()) return 'Give the competition a name';
  if (!validYmd(m.date)) return 'Enter the date as YYYY-MM-DD';
  if (!m.weightClass) return 'Choose a weight class';
  return null;
}
/** Edits a copy and saves it only when the details are valid. */
export function EditMeet({ m, onClose }: { m: Competition; onClose: () => void }) {
  const [x, setX] = useState<Competition>(m);
  const save = () => {
    const bad = meetProblem(x);
    if (bad) return toast(bad, 'bad');
    get().patch('competitions', m.id, { name: x.name.trim(), date: x.date, location: x.location, federation: x.federation, sex: x.sex, weightClass: x.weightClass, equipment: x.equipment, targetTotal: x.targetTotal });
    onClose();
  };
  return <Sheet open onClose={onClose} title="Competition" footer={<Btn title="Save" onPress={save} />}><MeetForm m={x} set={(p) => setX((y) => ({ ...y, ...p }))} /></Sheet>;
}
function NewMeet({ onClose }: { onClose: () => void }) {
  const d = useData();
  const [m, setM] = useState<Competition>({ id: makeId(), modifiedAt: 0, name: '', date: addDays(ymd(d.now), 84), federation: d.profile?.federation ?? 'ipf', weightClass: d.profile?.weightClass ?? '', equipment: d.profile?.equipment ?? 'raw', sex: d.profile?.sex, attempts: emptyAttempts(), status: 'planned', prep: PREP_LIST.map((text) => ({ text, done: false })) });
  const save = () => {
    const bad = meetProblem(m);
    if (bad) return toast(bad, 'bad');
    get().put('competitions', { ...m, name: m.name.trim() });
    onClose();
    go(`/competition/${m.id}`);
  };
  return <Sheet open onClose={onClose} title="New competition" footer={<Btn title="Add competition" onPress={save} />}><MeetForm m={m} set={(p) => setM((x) => ({ ...x, ...p }))} /></Sheet>;
}
function FedSheet({ f, onClose }: { f?: Federation; onClose: () => void }) {
  const [x, setX] = useState<Federation>(f ?? { id: `fed${makeId()}`, modifiedAt: 0, name: '', classesM: [], classesF: [], scoring: 'dots', custom: true });
  const [men, setMen] = useState(x.classesM.join(', '));
  const [women, setWomen] = useState(x.classesF.join(', '));
  const parse = (s: string) => [...new Set(s.split(/[\s,;]+/).map(Number).filter((n) => n >= 25 && n <= 250))].sort((a, b) => a - b);
  const save = () => {
    const y = { ...x, name: x.name.trim(), classesM: parse(men), classesF: parse(women) };
    if (!y.name || !y.classesM.length || !y.classesF.length) return toast('Add a name and at least one class for each category', 'bad');
    get().put('federations', y);
    onClose();
  };
  return (
    <Sheet open onClose={onClose} title={f ? 'Edit federation' : 'New federation'} footer={<View style={{ flexDirection: 'row', gap: 10 }}>{f ? <Btn title="Delete" kind="danger" onPress={() => { get().remove('federations', f.id); onClose(); }} style={{ flex: 1 }} /> : null}<Btn title="Save" onPress={save} style={{ flex: 2 }} /></View>}>
      <Field label="Name" value={x.name} onChange={(name) => setX({ ...x, name })} />
      <Field label="Men's class limits (kg)" value={men} onChange={setMen} placeholder="66, 74, 83, 93" />
      <Field label="Women's class limits (kg)" value={women} onChange={setWomen} placeholder="52, 57, 63, 69" />
      <T k="strong">Scoring formula</T>
      <Chips options={[{ v: 'gl', label: 'IPF GL' }, { v: 'dots', label: 'DOTS' }, { v: 'wilks', label: 'Wilks' }, { v: 'wilks2', label: 'Wilks-2' }]} value={x.scoring} onChange={(scoring) => setX({ ...x, scoring })} />
      <Note>{SCORE_VERSIONS[x.scoring]}</Note>
    </Sheet>
  );
}
