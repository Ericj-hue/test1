import { useState } from 'react';
import { View } from 'react-native';

import { art } from '@/art';
import { Btn, Chips, Cols, Empty, go, Head, List, Panel, Row, Screen, Sheet, T, Tag } from '@/components/ui';
import { adherence, BLOCK_LABEL, emptyProgram, fmt, fmtBig, fromTemplate, LIFTS, niceDate, periodStats, roundTo, suggestedTm, TEMPLATES, totalWeeks, ymd, type Lift, type Program, type Template, nowMs } from '@/engine';
import { get, useData, useUnit } from '@/store';
import { c } from '@/theme';

/** Best single or recent estimate, whichever is lower, so training maxes start conservative. */
export function useTm(): Program['trainingMax'] {
  const d = useData();
  const best: Partial<Record<Lift, number>> = {};
  for (const l of LIFTS) {
    const b = d.records.best[l]?.kg;
    const e = d.records.e1[l]?.kg;
    best[l] = b && e ? Math.max(b, Math.min(e, b * 1.05)) : (b ?? e);
  }
  return suggestedTm(best, d.unit === 'kg' ? 2.5 : 2.268);
}

export default function Programs() {
  const d = useData();
  const u = useUnit();
  const tm = useTm();
  const [pick, setPick] = useState<Template | null>(null);
  const [cmp, setCmp] = useState(false);
  const list = Object.values(d.db.programs).sort((a, b) => Number(b.active) - Number(a.active) || b.modifiedAt - a.modifiedAt);
  const create = (p: Program) => {
    get().put('programs', p);
    go(`/program/${p.id}`);
  };
  return (
    <Screen title="Programs" sub="Percentages, RPE, blocks, deloads and tapers. Weights follow your training maxes." art={art.train}>
      <View>
        <Head right={<Btn small title="Build my own" icon="plus" onPress={() => create(emptyProgram(tm, u === 'kg' ? 2.5 : 2.268))} />}>Yours</Head>
        {list.length ? (
          <List>{list.map((p, i) => { const a = adherence(p, Object.values(d.db.workouts)); return <Row key={p.id} title={p.name} sub={`${p.split}, ${p.days.length} days, ${totalWeeks(p)} weeks${p.startDate ? `, from ${niceDate(p.startDate)}` : ''}${a.done ? `. ${a.done} sessions done` : ''}`} right={p.active ? <Tag color={c.orange}>Active</Tag> : p.endedDate ? <Tag>Finished</Tag> : undefined} onPress={() => go(`/program/${p.id}`)} last={i === list.length - 1} />; })}</List>
        ) : <Empty icon="list" title="No programs yet" text="Start from a template below, or build your own." />}
        {list.length > 1 ? <Btn small kind="ghost" title="Compare programs" onPress={() => setCmp(true)} style={{ marginTop: 10, alignSelf: 'flex-start' }} /> : null}
      </View>
      <View>
        <Head>Templates</Head>
        <Cols min={290}>
          {TEMPLATES.map((t) => (
            <Panel key={t.id} onPress={() => setPick(t)} label={t.name} style={{ gap: 6 }}>
              <T k="label" color={c.orange}>{t.days.length} days, {t.split.toLowerCase()}</T>
              <T k="h2">{t.name}</T>
              <T k="small">{t.text}</T>
              <T k="label">{t.level}</T>
            </Panel>
          ))}
        </Cols>
      </View>
      <Sheet open={!!pick} onClose={() => setPick(null)} title={pick?.name ?? ''} footer={<Btn title="Use this template" onPress={() => { if (pick) { const p = fromTemplate(pick, tm, u === 'kg' ? 2.5 : 2.268); setPick(null); create(p); } }} />}>
        <T k="body">{pick?.text}</T>
        <T k="strong">Blocks</T>
        <Chips options={(pick?.blocks ?? []).map((b, i) => ({ v: i, label: BLOCK_LABEL[b] }))} value={-1} onChange={() => {}} />
        {pick?.days.map((x) => <View key={x.id}><T k="strong">{x.name}</T><T k="small">{x.exercises.map((e) => `${d.ex[e.exerciseId]?.name} ${e.sets.map((s) => `${s.count}×${s.reps}${s.load === 'pct' ? ` @${s.value}%` : s.load === 'rpe' ? ` @RPE ${s.value}` : ''}`).join(' + ')}`).join(', ')}</T></View>)}
        <T k="small">Suggested training maxes (90%): {LIFTS.map((l) => `${l} ${tm[l] ? fmt(roundTo(tm[l]!, 0.5), u) : 'not set'}`).join(', ')}. You can change them next.</T>
      </Sheet>
      <Compare open={cmp} onClose={() => setCmp(false)} />
    </Screen>
  );
}

function Compare({ open, onClose }: { open: boolean; onClose: () => void }) {
  const d = useData();
  const u = useUnit();
  const list = Object.values(d.db.programs);
  const [a, setA] = useState(list[0]?.id ?? '');
  const [b, setB] = useState(list[1]?.id ?? '');
  const A = d.db.programs[a];
  const B = d.db.programs[b];
  const ws = Object.values(d.db.workouts);
  const col = (p?: Program) => {
    if (!p) return null;
    const ad = adherence(p, ws);
    const st = p.startDate ? periodStats(d.sets.filter((s) => s.workout.programId === p.id), d.ex, {}) : null;
    return { Days: String(p.days.length), Weeks: String(totalWeeks(p)), 'Sets a week': String(p.days.reduce((n, x) => n + x.exercises.reduce((m, e) => m + e.sets.filter((s) => s.kind !== 'warmup').reduce((q, s) => q + s.count, 0), 0), 0)), 'Sessions done': `${ad.done}${ad.planned ? ` of ${ad.planned}` : ''}`, 'Sets done': ad.plannedSets ? `${ad.sets} of ${ad.plannedSets}` : String(ad.sets), [`Volume (${u})`]: st ? fmtBig(st.kg, u) : '–', 'Average RPE': st?.rpe ? st.rpe.toFixed(1) : '–', 'Squat estimate': fmt(st?.e1.squat, u), 'Bench estimate': fmt(st?.e1.bench, u), 'Deadlift estimate': fmt(st?.e1.deadlift, u) } as Record<string, string>;
  };
  const x = col(A);
  const y = col(B);
  const opts = list.map((p) => ({ v: p.id, label: p.name }));
  return (
    <Sheet open={open} onClose={onClose} title="Compare programs">
      <Chips wrap={false} options={opts} value={a} onChange={setA} />
      <Chips wrap={false} options={opts} value={b} onChange={setB} />
      {x && y ? Object.keys(x).map((k) => <View key={k} style={{ flexDirection: 'row', paddingVertical: 6, borderBottomWidth: 1, borderColor: c.line }}><T k="small" style={{ flex: 1.2 }}>{k}</T><T k="strong" style={{ flex: 1 }}>{x[k]}</T><T k="strong" style={{ flex: 1 }} color={c.silver}>{y[k]}</T></View>) : <T k="small">Choose two programs.</T>}
      <T k="label">{ymd(nowMs()) ? 'Estimates come only from sessions logged with each program.' : ''}</T>
    </Sheet>
  );
}
