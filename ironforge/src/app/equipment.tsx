import { useState } from 'react';
import { View } from 'react-native';

import { NumField } from '@/components/ProfileForm';
import { useRacks } from './plates';
import { Btn, Chips, confirm, Field, Head, IconBtn, List, Note, Row, Screen, Sheet, T, Tag, toast } from '@/components/ui';
import { BUILT_IN_RACKS, fmt, fromKg, makeId, smallestStep, toKg, type Rack, type Unit } from '@/engine';
import { get, useUnit } from '@/store';
import { c } from '@/theme';

export default function Equipment() {
  const u = useUnit();
  const racks = useRacks();
  const [edit, setEdit] = useState<Rack | null>(null);
  const mine = new Set(Object.keys(get().db.racks));
  const active = racks.find((r) => r.active && mine.has(r.id));
  const use = (r: Rack) => {
    for (const x of Object.values(get().db.racks)) if (x.active && x.id !== r.id) get().patch('racks', x.id, { active: false });
    get().put('racks', { ...r, active: true });
    toast(`${r.name} in use`);
  };
  return (
    <Screen title="Equipment" sub="Used by the plate calculator, the logger and weight steps." narrow tint={c.orange} right={<Btn small icon="plus" title="New" onPress={() => setEdit({ ...BUILT_IN_RACKS[0], id: `r${makeId()}`, name: '', active: false })} />}>
      <List>{racks.map((r, i) => <Row key={r.id} icon="plate" color={active?.id === r.id ? c.orange : c.silver} title={r.name} sub={`${fmt(r.barKg, u)} bar${r.collarKg ? `, ${fmt(r.collarKg, u)} collars` : ''}, smallest jump ${fmt(smallestStep(r), u)}`} right={active?.id === r.id || (!active && r.id === (u === 'lb' ? 'lb' : 'gym')) ? <Tag color={c.orange}>In use</Tag> : <Btn small kind="ghost" title="Use" onPress={() => use(r)} />} onPress={() => setEdit(r)} last={i === racks.length - 1} />)}</List>
      <Note>Tap one to change the bar, collars or plates. Built-in sets can be edited too; your version replaces them.</Note>
      {edit ? <EditRack r={edit} u={u} onClose={() => setEdit(null)} mine={mine.has(edit.id)} /> : null}
    </Screen>
  );
}
function EditRack({ r, u, onClose, mine }: { r: Rack; u: Unit; onClose: () => void; mine: boolean }) {
  const [x, setX] = useState<Rack>({ ...r, plates: r.plates.map((p) => ({ ...p })) });
  const [add, setAdd] = useState<number | undefined>();
  const save = () => {
    if (!x.name.trim()) return toast('Give it a name', 'bad');
    if (!x.plates.some((p) => p.pairs > 0)) return toast('Add at least one pair of plates', 'bad');
    get().put('racks', { ...x, name: x.name.trim(), active: x.active && mine });
    onClose();
  };
  return (
    <Sheet open onClose={onClose} title="Bar and plates" footer={<View style={{ flexDirection: 'row', gap: 10 }}>{mine ? <Btn title={BUILT_IN_RACKS.some((b) => b.id === r.id) ? 'Reset' : 'Delete'} kind="danger" style={{ flex: 1 }} onPress={() => void confirm('Remove this set?', undefined, 'Remove', true).then((y) => { if (y) { get().remove('racks', r.id); onClose(); } })} /> : null}<Btn title="Save" style={{ flex: 2 }} onPress={save} /></View>}>
      <Field label="Name" value={x.name} onChange={(name) => setX({ ...x, name })} max={40} />
      <T k="strong">Bar</T>
      <Chips options={[20, 15, 10, 25, 20.412].map((v) => ({ v, label: v === 20.412 ? '45 lb' : `${v} kg` }))} value={x.barKg} onChange={(barKg) => setX({ ...x, barKg })} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}><NumField key={x.barKg} label="Bar weight" suffix={u} value={fromKg(x.barKg, u)} lo={1} hi={100} onChange={(n) => n && setX({ ...x, barKg: toKg(n, u) })} /></View>
        <View style={{ flex: 1 }}><NumField label="Each collar" suffix={u} value={fromKg(x.collarKg, u)} lo={0} hi={12} onChange={(n) => setX({ ...x, collarKg: toKg(n ?? 0, u) })} /></View>
      </View>
      <Head>Pairs of plates</Head>
      {x.plates.map((p, i) => (
        <View key={p.kg} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <T k="strong" style={{ flex: 1 }}>{fmt(p.kg, u)}</T>
          <IconBtn name="minus" label={`Fewer ${fmt(p.kg, u)}`} disabled={p.pairs <= 0} onPress={() => setX({ ...x, plates: x.plates.map((q, k) => (k === i ? { ...q, pairs: q.pairs - 1 } : q)) })} />
          <T k="num" size={22} center style={{ width: 34 }}>{p.pairs}</T>
          <IconBtn name="plus" label={`More ${fmt(p.kg, u)}`} disabled={p.pairs >= 20} onPress={() => setX({ ...x, plates: x.plates.map((q, k) => (k === i ? { ...q, pairs: q.pairs + 1 } : q)) })} />
          <IconBtn name="trash" label={`Remove ${fmt(p.kg, u)}`} color={c.mute} onPress={() => setX({ ...x, plates: x.plates.filter((_, k) => k !== i) })} />
        </View>
      ))}
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-end' }}><View style={{ flex: 1 }}><NumField key={x.plates.length} label="Add a plate" suffix={u} value={undefined} lo={0.1} hi={120} onChange={setAdd} /></View><Btn small title="Add" disabled={!add} onPress={() => { const kg = toKg(add!, u); if (!x.plates.some((p) => p.kg === kg)) setX({ ...x, plates: [...x.plates, { kg, pairs: 1 }].sort((a, b) => b.kg - a.kg) }); setAdd(undefined); }} /></View>
    </Sheet>
  );
}
