import { useState } from 'react';
import { View } from 'react-native';

import { Btn, Chips, confirm, Empty, Field, go, Grid, Head, List, Panel, Row, Screen, Sheet, T, toast } from '@/components/ui';
import { addDays, adherence, BLOCK_LABEL, fmt, fmtBig, LIFT_SHORT, LIFTS, makeId, niceDate, periodStats, r1, validYmd, ymd, type BlockKind, type Cycle } from '@/engine';
import { get, useData, useUnit } from '@/store';
import { giveXp } from '@/store/actions';
import { c, LIFT_TEXT } from '@/theme';

export default function Cycles() {
  const d = useData();
  const u = useUnit();
  const list = Object.values(d.db.cycles).sort((a, b) => b.start.localeCompare(a.start));
  const [sel, setSel] = useState<string | null>(null);
  const [edit, setEdit] = useState<Cycle | null>(null);
  const x = list.find((q) => q.id === sel) ?? list[0];
  const st = x ? periodStats(d.sets, d.ex, { from: x.start, to: x.end }) : null;
  const span = x ? Math.round((new Date(`${x.end}T12:00`).getTime() - new Date(`${x.start}T12:00`).getTime()) / 86400000) + 1 : 0;
  const prev = x ? periodStats(d.sets, d.ex, { from: addDays(x.start, -span), to: addDays(x.start, -1) }) : null;
  const prog = x?.programId ? d.db.programs[x.programId] : undefined;
  const ad = prog && x ? adherence(prog, Object.values(d.db.workouts), x.end < ymd(d.now) ? x.end : ymd(d.now)) : null;
  const recs = x ? d.records.events.filter((e) => e.date >= x.start && e.date <= x.end).length : 0;
  const blank = (): Cycle => ({ id: makeId(), modifiedAt: 0, name: '', kind: 'strength', start: ymd(d.now), end: addDays(ymd(d.now), 27) });
  return (
    <Screen title="Training cycles" sub="Name a stretch of training and see what it did." narrow tint={c.orange} right={<Btn small icon="plus" title="New" onPress={() => setEdit(blank())} />}>
      {!list.length ? <Empty icon="flag" title="No cycles yet" text="Starting a program adds one. You can also add your own, past or future." action="Add a cycle" onPress={() => setEdit(blank())} /> : (
        <>
          <List>{list.map((q, i) => <Row key={q.id} title={q.name} sub={`${q.kind === 'custom' ? 'Program' : BLOCK_LABEL[q.kind]}, ${niceDate(q.start)} to ${niceDate(q.end, true)}`} color={q.id === x?.id ? c.orange : undefined} icon={q.id === x?.id ? 'check' : 'flag'} onPress={() => setSel(q.id)} last={i === list.length - 1} />)}</List>
          {x && st && prev ? (
            <View style={{ gap: 14 }}>
              <Head right={<Btn small kind="ghost" title="Edit" onPress={() => setEdit(x)} />} sub={`Against the ${span} days before`}>{`${x.name} report`}</Head>
              <Grid min={120} cells={[
                { label: 'Sessions', value: String(st.sessions), sub: `before ${prev.sessions}` }, { label: 'Working sets', value: String(st.sets), sub: `before ${prev.sets}` }, { label: `Volume (${u})`, value: fmtBig(st.kg, u), sub: `before ${fmtBig(prev.kg, u)}` }, { label: 'Average RPE', value: st.rpe === null ? '–' : String(r1(st.rpe)) }, { label: 'Records', value: String(recs), color: c.orange },
                ...LIFTS.map((l) => ({ label: `${LIFT_SHORT[l]} estimate`, value: fmt(st.e1[l], u), sub: st.e1[l] && prev.e1[l] ? `${st.e1[l]! - prev.e1[l]! >= 0 ? '+' : ''}${fmt(r1(st.e1[l]! - prev.e1[l]!), u)}` : undefined, color: LIFT_TEXT[l] })),
                ...(ad ? [{ label: 'Planned sessions', value: `${ad.done}/${ad.planned}` }] : []),
              ]} />
              {x.notes ? <Panel><T k="body">{x.notes}</T></Panel> : null}
              <Btn small kind="ghost" title="Replay in time machine" onPress={() => go('/timemachine')} style={{ alignSelf: 'flex-start' }} />
            </View>
          ) : null}
        </>
      )}
      {edit ? <Edit x={edit} isNew={!d.db.cycles[edit.id]} onClose={() => setEdit(null)} onSave={(q) => { get().put('cycles', q); setSel(q.id); setEdit(null); if (q.end < ymd(Date.now()) && periodStats(d.sets, d.ex, { from: q.start, to: q.end }).sessions >= 8) giveXp('cycle', q.id, `${q.name} completed`); }} /> : null}
    </Screen>
  );
}
function Edit({ x, isNew, onClose, onSave }: { x: Cycle; isNew: boolean; onClose: () => void; onSave: (x: Cycle) => void }) {
  const [q, setQ] = useState(x);
  const ok = validYmd(q.start) && validYmd(q.end) && q.start <= q.end;
  return (
    <Sheet open onClose={onClose} title={isNew ? 'New cycle' : 'Edit cycle'} footer={<View style={{ flexDirection: 'row', gap: 10 }}>{isNew ? null : <Btn title="Delete" kind="danger" style={{ flex: 1 }} onPress={() => void confirm('Delete cycle?', 'Sessions are kept.', 'Delete', true).then((y) => { if (y) { get().remove('cycles', q.id); onClose(); } })} />}<Btn title="Save" style={{ flex: 2 }} onPress={() => (!q.name.trim() ? toast('Give it a name', 'bad') : !ok ? toast('Check the dates', 'bad') : onSave({ ...q, name: q.name.trim() }))} /></View>}>
      <Field label="Name" value={q.name} onChange={(name) => setQ({ ...q, name })} />
      <Chips options={[...(Object.keys(BLOCK_LABEL) as BlockKind[]).map((v) => ({ v: v as Cycle['kind'], label: BLOCK_LABEL[v] })), { v: 'custom' as Cycle['kind'], label: 'Other' }]} value={q.kind} onChange={(kind) => setQ({ ...q, kind })} />
      <View style={{ flexDirection: 'row', gap: 10 }}><Field style={{ flex: 1 }} label="Start" value={q.start} onChange={(start) => setQ({ ...q, start })} error={validYmd(q.start) ? null : 'YYYY-MM-DD'} /><Field style={{ flex: 1 }} label="End" value={q.end} onChange={(end) => setQ({ ...q, end })} error={validYmd(q.end) ? (q.end < q.start ? 'After the start' : null) : 'YYYY-MM-DD'} /></View>
      <Field label="Notes" value={q.notes ?? ''} onChange={(notes) => setQ({ ...q, notes })} multiline />
    </Sheet>
  );
}
