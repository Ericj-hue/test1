import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { art } from '@/art';
import { EditMeet } from '../competitions';
import { NumField } from '@/components/ProfileForm';
import { Btn, confirm, Empty, Field, go, Grid, Head, List, Note, Panel, parseNum, Row, Screen, T, toast } from '@/components/ui';
import { attemptProblems, byLift, countdown, dots, FEDERATIONS, fmt, fromKg, ipfGl, LIFT_NAME, LIFTS, makeId, meetResult, niceDate, periodStats, roundTo, schedule, SCORE_VERSIONS, score, splitTarget, suggestAttempts, toKg, toLimit, weightClass, wilks2, addDays, ymd, type Attempt, type Competition, type Lift, type Unit } from '@/engine';
import { outcomeText, shareText } from '@/services/share';
import { get, useData, useUnit } from '@/store';
import { bodyweightNow, celebrate, giveXp, logDone, notice } from '@/store/actions';
import { alpha, c, LIFT_COLOR, LIFT_TEXT, useLayout } from '@/theme';

export default function CompetitionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const d = useData();
  const u = useUnit();
  const { gutter } = useLayout();
  const [edit, setEdit] = useState(false);
  const [task, setTask] = useState('');
  const m = d.db.competitions[id];
  if (!m) return <Screen title="Not found"><Empty icon="trophy" title="This competition is gone" text="It was deleted." action="Back" onPress={() => router.replace('/competitions')} /></Screen>;
  const up = (p: Partial<Competition>) => get().patch('competitions', m.id, p);
  const r = meetResult(m);
  const n = countdown(m, ymd(d.now));
  const fed = [...FEDERATIONS, ...Object.values(d.db.federations)].find((f) => f.id === m.federation) ?? FEDERATIONS[0];
  const sex = m.sex ?? d.profile?.sex ?? 'male';
  const bw = m.weighInKg;
  const now = bodyweightNow(d.db);
  const lim = now ? toLimit(m.weightClass, now) : null;
  const best = (l: Lift) => d.records.best[l]?.kg;
  const plan = splitTarget(m.targetTotal ?? 0, { squat: best('squat'), bench: best('bench'), deadlift: best('deadlift') });
  const fill = () => {
    const a = { ...m.attempts };
    let any = false;
    for (const l of LIFTS) {
      const third = m.targetTotal && plan ? plan[l] : best(l);
      if (!third || a[l].some((x) => x.result)) continue;
      const s = suggestAttempts(third);
      a[l] = a[l].map((x, i) => ({ ...x, kg: s[i] }));
      any = true;
    }
    if (!any) return toast('Needs a best for each lift, and no recorded attempts', 'info');
    up({ attempts: a });
    toast('Attempts filled in. Adjust them freely.');
  };
  const setAtt = (l: Lift, i: number, p: Partial<Attempt>) => up({ attempts: { ...m.attempts, [l]: m.attempts[l].map((x, k) => (k === i ? { ...x, ...p } : x)) } });
  const errors = LIFTS.flatMap((l) => attemptProblems(m.attempts[l], best(l)).filter((p) => p.level === 'error'));
  const finish = async () => {
    if (errors.length) return toast('Fix the attempts marked in red first', 'bad');
    if (!r.taken) return toast('Record at least one attempt', 'bad');
    if (r.total && !bw) return toast('Enter the weigh-in weight for scoring', 'bad');
    if (!(await confirm('Finish competition?', 'The result is added to your records. You can still edit it later.', 'Finish'))) return;
    up({ status: 'done' });
    const before = d.records.meetTotal?.kg ?? 0;
    const xp = r.total ? giveXp('challenge', `meet-${m.id}`, `${m.name} finished`) : 0;
    if (r.total) {
      notice('pr', `${m.name}: ${fmt(r.total, u)} total`, `${r.good} of ${r.taken} attempts good`, `/competition/${m.id}`, `meet-${m.id}`);
      if (r.total > before) celebrate({ id: makeId(), total: r.total, xp, also: [], meet: { id: m.id, name: m.name, total: r.total } });
    }
    logDone();
  };
  const prep = m.prep ?? [];
  const weeks = Math.max(0, Math.min(12, Math.ceil(n / 7)));
  const prepStats = periodStats(d.sets, d.ex, { from: addDays(m.date, -84), to: m.date });
  const prog = Object.values(d.db.programs).find((x) => x.active);
  const sessions = schedule(prog, Object.values(d.db.workouts), ymd(d.now), Math.max(0, Math.min(90, n)));
  const share = async () => {
    const t = outcomeText(await shareText(`${m.name}, ${niceDate(m.date, true)}\n${LIFTS.map((l) => `${LIFT_NAME[l]}: ${m.attempts[l].map((x) => (x.kg ? `${x.kg}${x.result === 'good' ? ' good' : x.result === 'miss' ? ' no lift' : ''}` : '–')).join(' / ')}`).join('\n')}\nTotal ${r.total ?? 'none'} kg${bw && r.total ? `, ${dots(sex, bw, r.total).toFixed(2)} DOTS` : ''}`));
    if (t) toast(t);
  };
  return (
    <Screen art={art.competition} artHeight={360} hero={
      <View style={{ paddingHorizontal: gutter, paddingBottom: 18 }}>
        <T k="h1">{m.name}</T>
        <T k="small" color={c.silver}>{niceDate(m.date, true)}{m.location ? `, ${m.location}` : ''}. {fed.name}, {m.weightClass} kg, {m.equipment}</T>
        {m.status === 'planned' ? <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}><T k="hero" size={92} color={c.orange}>{n > 0 ? n : n === 0 ? 'Today' : 'Past'}</T>{n > 0 ? <T k="h2" style={{ paddingBottom: 14 }}>days to go</T> : null}</View> : <T k="hero" size={80}>{r.total ? fmt(r.total, u) : 'No total'}</T>}
      </View>
    }>
      <Grid min={108} cells={[
        ...LIFTS.map((l) => ({ label: `Best ${l}`, value: r.best[l] ? fmt(r.best[l], u) : '–', color: LIFT_TEXT[l] })),
        { label: 'Total', value: r.total ? fmt(r.total, u) : '–', color: c.orange },
        { label: 'DOTS', value: bw && r.total ? dots(sex, bw, r.total).toFixed(2) : '–' },
        { label: 'IPF GL', value: bw && r.total ? ipfGl(sex, bw, r.total, m.equipment).toFixed(2) : '–' },
        { label: 'Wilks-2', value: bw && r.total ? wilks2(sex, bw, r.total).toFixed(2) : '–' },
        ...(fed.scoring === 'wilks' ? [{ label: 'Wilks', value: bw && r.total ? score('wilks', sex, bw, r.total).toFixed(2) : '–' }] : []),
      ]} />
      <T k="label">Ranked here by {SCORE_VERSIONS[fed.scoring]}. {m.equipment === 'multi' || m.equipment === 'wraps' ? 'IPF GL is not defined for this equipment; the nearest division is used.' : ''}</T>
      {r.bombed.length ? <Note tone="warn" title="No total">Three misses on {r.bombed.map((l) => LIFT_NAME[l].toLowerCase()).join(' and ')}, so there is no total for this meet.</Note> : null}
      <View>
        <Head right={m.status === 'planned' ? <Btn small kind="ghost" title="Suggest" onPress={fill} /> : undefined} sub="Type a weight, then mark good or no lift">Attempts</Head>
        <View style={{ gap: 12 }}>{LIFTS.map((l) => <LiftAttempts key={l} l={l} m={m} best={best(l)} set={setAtt} u={u} />)}</View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        <View style={{ flexGrow: 1, flexBasis: 150 }}><NumField key={`w${u}`} label="Weigh-in" value={bw ? fromKg(bw, u) : undefined} lo={u === 'kg' ? 30 : 66} hi={u === 'kg' ? 300 : 660} suffix={u} onChange={(x) => up({ weighInKg: x ? toKg(x, u) : undefined })} hint={bw ? `Class by weigh-in: ${weightClass(fed, sex, bw)}` : undefined} /></View>
        <View style={{ flexGrow: 1, flexBasis: 150 }}><NumField label="Place" value={m.place} lo={1} hi={500} onChange={(x) => up({ place: x ? Math.round(x) : undefined })} /></View>
      </View>
      {bw && weightClass(fed, sex, bw) !== m.weightClass ? <Note tone="warn">The weigh-in puts you in the {weightClass(fed, sex, bw)} kg class, not {m.weightClass}.</Note> : null}
      {m.status === 'planned' ? (
        <>
          <View>
            <Head>Meet plan</Head>
            <Panel style={{ gap: 8 }}>
              {plan && m.targetTotal ? <T k="body">For {fmt(m.targetTotal, u)}: squat {fmt(plan.squat, u)}, bench {fmt(plan.bench, u)}, deadlift {fmt(plan.deadlift, u)}. Your bests add up to {fmt(d.records.total, u)}.</T> : <T k="small">Set a target total and log bests for all three lifts to split it between them.</T>}
              {lim !== null ? <T k="body" color={lim >= 0 ? c.good : c.warn}>{lim >= 0 ? `${fmt(roundTo(lim, 0.1), u)} inside the ${m.weightClass} kg limit right now.` : `${fmt(roundTo(-lim, 0.1), u)} over the ${m.weightClass} kg limit right now. Avoid rapid cuts; consider the next class or talk to a dietitian.`}</T> : null}
              <T k="small">{weeks ? `${weeks} weeks left. ${sessions.filter((s) => !s.done).length} sessions are scheduled before the meet.` : 'Meet week.'} {n <= 10 && n >= 0 ? 'Keep the bar light and rest.' : n <= 28 && n > 0 ? 'Heaviest singles belong in this window, then taper.' : ''}</T>
              {!prog ? <Btn small kind="ghost" title="Find a peaking program" onPress={() => go('/programs')} style={{ alignSelf: 'flex-start' }} /> : null}
            </Panel>
          </View>
          <View>
            <Head>Preparation</Head>
            <List>{prep.map((p, i) => <Row key={i} title={p.text} icon={p.done ? 'check' : 'list'} color={p.done ? c.good : c.mute} right={<Btn small kind="ghost" title={p.done ? 'Undo' : 'Done'} onPress={() => up({ prep: prep.map((x, k) => (k === i ? { ...x, done: !x.done } : x)) })} />} last={i === prep.length - 1} />)}</List>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 10, alignItems: 'center' }}><Field style={{ flex: 1 }} value={task} onChange={setTask} placeholder="Add a task" /><Btn small title="Add" disabled={!task.trim()} onPress={() => { up({ prep: [...prep, { text: task.trim(), done: false }] }); setTask(''); }} /></View>
          </View>
        </>
      ) : (
        <View>
          <Head sub="The 12 weeks before">Competition report</Head>
          <Grid min={120} cells={[{ label: 'Attempts', value: `${r.good}/${r.taken}`, sub: 'good lifts' }, { label: 'Against target', value: m.targetTotal && r.total ? `${r.total - m.targetTotal >= 0 ? '+' : ''}${fmt(r.total - m.targetTotal, u)}` : '–' }, { label: 'Sessions', value: String(prepStats.sessions) }, { label: 'Working sets', value: String(prepStats.sets) }, ...LIFTS.map((l) => { const e = Math.max(0, ...d.sets.filter(byLift(d.ex, l, true)).filter((s) => s.date < m.date && s.date > addDays(m.date, -56)).map((s) => s.e1 ?? 0)); return { label: `${LIFT_NAME[l]} vs estimate`, value: e && r.best[l] ? `${Math.round((r.best[l]! / e) * 100)}%` : '–', sub: e ? `estimate ${fmt(e, u)}` : undefined }; })]} />
        </View>
      )}
      <Field label="Notes" value={m.notes ?? ''} onChange={(notes) => up({ notes })} multiline />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {m.status === 'planned' ? <Btn title="Finish competition" icon="flag" onPress={() => void finish()} /> : <Btn title="Reopen" kind="ghost" onPress={() => up({ status: 'planned' })} />}
        <Btn title="Edit details" icon="edit" kind="ghost" onPress={() => setEdit(true)} />
        <Btn title="Share" icon="share" kind="ghost" onPress={() => void share()} />
        <Btn title="Delete" kind="danger" onPress={() => void confirm('Delete competition?', 'Its lifts are removed from your records.', 'Delete', true).then((ok) => { if (ok) { get().remove('competitions', m.id); router.replace('/competitions'); } })} />
      </View>
      {edit ? <EditMeet m={m} onClose={() => setEdit(false)} /> : null}
    </Screen>
  );
}

function LiftAttempts({ l, m, best, set, u }: { l: Lift; m: Competition; best?: number; set: (l: Lift, i: number, p: Partial<Attempt>) => void; u: Unit }) {
  const probs = attemptProblems(m.attempts[l], best);
  return (
    <Panel accent={LIFT_COLOR[l]} style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}><T k="h3" color={LIFT_TEXT[l]} style={{ flex: 1 }}>{LIFT_NAME[l]}</T><T k="label">{best ? `Best ${fmt(best, u)}` : ''}</T></View>
      <View style={{ flexDirection: 'row', gap: 8 }}>{m.attempts[l].map((a, i) => <AttemptCell key={i} l={l} i={i} a={a} set={set} u={u} />)}</View>
      {probs.map((p, i) => <T key={i} k="label" color={p.level === 'error' ? '#FF8A8A' : c.warn}>Attempt {p.index + 1}: {p.text}</T>)}
      <Field value={m.attempts[l][2].notes ?? ''} onChange={(notes) => set(l, 2, { notes })} placeholder="Notes on these attempts" />
    </Panel>
  );
}
function AttemptCell({ l, i, a, set, u }: { l: Lift; i: number; a: Attempt; set: (l: Lift, i: number, p: Partial<Attempt>) => void; u: Unit }) {
  const [text, setText] = useState<string | null>(null);
  const mark = (v: 'good' | 'miss') => set(l, i, { result: a.result === v ? undefined : v });
  const b = (v: 'good' | 'miss', label: string, col: string) => (
    <Pressable onPress={() => mark(v)} disabled={!a.kg} accessibilityRole="button" accessibilityState={{ selected: a.result === v }} accessibilityLabel={`${LIFT_NAME[l]} attempt ${i + 1} ${label}`} style={{ flex: 1, height: 44, borderRadius: 4, alignItems: 'center', justifyContent: 'center', borderWidth: 1, opacity: a.kg ? 1 : 0.4, borderColor: a.result === v ? col : c.lineStrong, backgroundColor: a.result === v ? alpha(col, 0.3) : 'transparent' }}><T k="label" color={a.result === v ? '#fff' : c.dim}>{label}</T></Pressable>
  );
  return (
    <View style={{ flex: 1, gap: 6, minWidth: 0 }}>
      <Field label={`${i + 1}`} numeric suffix="kg" value={text ?? (a.kg === undefined ? '' : String(a.kg))} onChange={(t) => { setText(t); const n = parseNum(t); if (!t.trim()) set(l, i, { kg: undefined, result: undefined }); else if (n !== undefined) set(l, i, { kg: n }); }} onBlur={() => setText(null)} placeholder="–" />
      {u === 'lb' && a.kg ? <T k="label">{fmt(a.kg, u)}</T> : null}
      <View style={{ flexDirection: 'row', gap: 4 }}>{b('good', 'Good', c.good)}{b('miss', 'No', c.bad)}</View>
    </View>
  );
}
