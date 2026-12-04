import { useState } from 'react';
import { View } from 'react-native';

import { Chips, Field, Grid, Head, Note, Panel, parseNum, Screen, T } from '@/components/ui';
import { dots, fromKg, ipfGl, SCORE_VERSIONS, toKg, wilks, wilks2, type Equipment, type Sex } from '@/engine';
import { setPrefs, useData, usePrefs, useUnit } from '@/store';
import { bodyweightNow } from '@/store/actions';
import { c } from '@/theme';

export default function Scores() {
  const d = useData();
  const u = useUnit();
  const pr = usePrefs();
  const bw0 = bodyweightNow(d.db);
  const [sex, setSex] = useState<Sex>(d.profile?.sex ?? 'male');
  const [eq, setEq] = useState<Equipment>(d.profile?.equipment ?? 'raw');
  const [bw, setBw] = useState(bw0 ? String(fromKg(bw0, u)) : '');
  const [t, setT] = useState(d.records.total ? String(fromKg(d.records.total, u)) : '');
  const b = parseNum(bw);
  const n = parseNum(t);
  const ok = b !== undefined && n !== undefined && b > 0;
  const kb = ok ? toKg(b, u) : 0;
  const kt = ok ? toKg(n, u) : 0;
  return (
    <Screen title="Scores" sub="Compare totals across bodyweights. Each formula is named with its version." narrow tint={c.orange}>
      <View style={{ flexDirection: 'row', gap: 10 }}><Field style={{ flex: 1 }} label="Bodyweight" numeric suffix={u} value={bw} onChange={setBw} /><Field style={{ flex: 1 }} label="Total" numeric suffix={u} value={t} onChange={setT} /></View>
      <Chips options={[{ v: 'male', label: "Men's" }, { v: 'female', label: "Women's" }]} value={sex} onChange={setSex} />
      <Chips options={[{ v: 'raw', label: 'Raw' }, { v: 'wraps', label: 'Wraps' }, { v: 'single', label: 'Single-ply' }, { v: 'multi', label: 'Multi-ply' }]} value={eq} onChange={setEq} />
      <Grid min={120} cells={[{ label: 'DOTS', value: ok ? dots(sex, kb, kt).toFixed(2) : '–', sub: SCORE_VERSIONS.dots, color: c.orange }, { label: 'IPF GL', value: ok ? ipfGl(sex, kb, kt, eq).toFixed(2) : '–', sub: SCORE_VERSIONS.gl }, { label: 'Wilks-2', value: ok ? wilks2(sex, kb, kt).toFixed(2) : '–', sub: SCORE_VERSIONS.wilks2 }, { label: 'Wilks', value: ok ? wilks(sex, kb, kt).toFixed(2) : '–', sub: SCORE_VERSIONS.wilks }, { label: 'Times bodyweight', value: ok ? `${(kt / kb).toFixed(2)}x` : '–' }]} />
      <View><Head>Show on the dashboard</Head><Chips options={[{ v: 'wilks2', label: 'Wilks-2' }, { v: 'wilks', label: 'Original Wilks' }]} value={pr.wilksVersion} onChange={(wilksVersion) => setPrefs({ wilksVersion })} /></View>
      <Panel style={{ gap: 8 }}>
        <T k="h3">How they are calculated</T>
        <T k="small">DOTS: 500 × total ÷ a fourth-degree polynomial of bodyweight. Bodyweight is limited to 40–210 kg (men) or 40–150 kg (women).</T>
        <T k="small">Wilks: 500 × total ÷ a fifth-degree polynomial. Wilks-2 uses 600 and the coefficients published in March 2020. The two scales are not interchangeable.</T>
        <T k="small">IPF GL: 100 × total ÷ (A − B × e^(−C × bodyweight)), with separate constants for sex and classic or equipped. Not defined under 35 kg.</T>
        <T k="small">Coefficients were checked against OpenPowerlifting&apos;s published source in December 2026.</T>
      </Panel>
      <Note>Your dashboard scores use best lifts from any day. A competition score uses lifts made on one day at the weigh-in weight.</Note>
    </Screen>
  );
}
