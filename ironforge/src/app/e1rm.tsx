import { useState } from 'react';
import { View } from 'react-native';

import { Chips, Field, Grid, Head, List, Note, parseNum, Row, Screen, T, ToggleRow } from '@/components/ui';
import { compileFormula, e1rm, fmt, FORMULAS, loadFor, MAX_E1RM_REPS, r1, RELIABILITY_TEXT, reliability, roundTo, toKg, type FormulaName } from '@/engine';
import { setPrefs, usePrefs, useUnit } from '@/store';
import { c } from '@/theme';

export default function E1rm() {
  const pr = usePrefs();
  const u = useUnit();
  const [w, setW] = useState(u === 'kg' ? '140' : '315');
  const [r, setR] = useState('5');
  const [custom, setCustom] = useState(pr.customFormula);
  const kg = parseNum(w);
  const reps = parseNum(r);
  const bad = reps === undefined || !Number.isInteger(reps) || reps < 1 ? 'Whole reps, 1 or more.' : reps > MAX_E1RM_REPS ? `Over ${MAX_E1RM_REPS} reps is too unreliable to estimate.` : null;
  const est = (formula: FormulaName) => (kg && !bad ? e1rm(toKg(kg, u), reps!, { ...pr, formula, useRir: false }) : null);
  const main = est(pr.formula);
  const rel = reps && !bad ? reliability(reps) : null;
  const ok = !!compileFormula(custom);
  return (
    <Screen title="1RM calculator" narrow tint={c.orange}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Field style={{ flex: 1 }} label="Weight" numeric suffix={u} value={w} onChange={setW} error={kg === undefined ? 'Enter a weight.' : null} />
        <Field style={{ flex: 1 }} label="Reps" numeric value={r} onChange={setR} error={bad} />
      </View>
      <View>
        <T k="label">Estimated max, {pr.formula === 'custom' ? 'your formula' : FORMULAS[pr.formula].label}</T>
        <T k="hero" size={84} color={c.orange}>{main ? fmt(r1(main), u) : '–'}</T>
        {rel ? <T k="small">{RELIABILITY_TEXT[rel]}</T> : null}
      </View>
      <Grid min={120} cells={[...(['epley', 'brzycki', 'lombardi'] as const).map((f) => ({ label: FORMULAS[f].label, value: est(f) ? fmt(r1(est(f)!), u) : '–', sub: FORMULAS[f].text })), { label: 'Yours', value: est('custom') && ok ? fmt(r1(est('custom')!), u) : '–', sub: pr.customFormula }]} />
      <View>
        <Head sub="Used everywhere in the app">Preferred formula</Head>
        <Chips options={[...(['epley', 'brzycki', 'lombardi'] as const).map((v) => ({ v: v as FormulaName, label: FORMULAS[v].label })), { v: 'custom' as FormulaName, label: 'My own' }]} value={pr.formula} onChange={(formula) => setPrefs({ formula })} />
        <View style={{ marginTop: 14 }}><Field label="My formula (w = weight, r = reps)" value={custom} onChange={(v) => { setCustom(v); if (compileFormula(v)) setPrefs({ customFormula: v }); }} error={ok ? null : 'Use numbers, w, r, + - * / ^ and brackets.'} max={80} /></View>
        <List style={{ marginTop: 14 }}><ToggleRow title="Count reps in reserve" sub="Adds logged reps in reserve (up to 4) to the reps used" value={pr.useRir} onChange={(useRir) => setPrefs({ useRir })} last /></List>
      </View>
      {main ? (
        <>
          <View><Head>Percentages</Head><List>{[95, 90, 85, 80, 75, 70, 65, 60, 50].map((p, i, a) => <Row key={p} title={`${p}%`} right={<T k="num" size={21}>{fmt(roundTo((main * p) / 100, u === 'kg' ? 2.5 : 2.268), u)}</T>} last={i === a.length - 1} />)}</List></View>
          <View><Head sub="With two reps in reserve (RPE 8)">Working weights</Head><List>{[1, 2, 3, 4, 5, 6, 8, 10].map((n, i, a) => <Row key={n} title={`${n} rep${n > 1 ? 's' : ''}`} right={<T k="num" size={21}>{fmt(roundTo(loadFor(main, n, 8, pr), u === 'kg' ? 2.5 : 2.268), u)}</T>} last={i === a.length - 1} />)}</List></View>
        </>
      ) : null}
      <Note>An estimate is not a tested max. It is least reliable at high reps and for movements you train rarely.</Note>
    </Screen>
  );
}
